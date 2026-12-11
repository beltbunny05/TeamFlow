#!/usr/bin/env python3
"""Small test-only HTTP proxy for deterministic distributed Saga failures."""
import json
import os
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

TARGET = os.environ.get("TARGET_URL", "http://project-service:8083")
EVENTS = []
RULES = []
LOCK = threading.Lock()


def event(kind, **data):
    value = {"at": time.time(), "event": kind, **data}
    with LOCK:
        EVENTS.append(value)
    return value


def match(rule, method, path, key):
    if rule.get("method") and rule["method"] != method:
        return False
    if rule.get("path") and rule["path"] != path:
        return False
    if rule.get("pathPrefix") and not path.startswith(rule["pathPrefix"]):
        return False
    if rule.get("idempotencyKey") and rule["idempotencyKey"] != key:
        return False
    return rule.get("remaining", 0) != 0


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        if self.path.startswith("/__admin/events"):
            self.reply(200, EVENTS)
            return
        self.forward()

    def do_POST(self):
        if self.path == "/__admin/reset":
            with LOCK:
                RULES.clear()
                EVENTS.clear()
            self.reply(200, {"ok": True})
            return
        if self.path == "/__admin/rules":
            body = self.read_body()
            rule = json.loads(body or b"{}")
            rule["remaining"] = int(rule.get("count", 1))
            with LOCK:
                RULES.append(rule)
            self.reply(200, rule)
            return
        if self.path == "/__admin/release":
            body = json.loads(self.read_body() or b"{}")
            rule_id = body.get("ruleId")
            released = 0
            with LOCK:
                for rule in RULES:
                    if rule.get("id") == rule_id:
                        rule["release"] = True
                        released += 1
            event("response_released", ruleId=rule_id)
            self.reply(200, {"released": released})
            return
        self.forward()

    def do_PUT(self):
        self.forward()

    def do_DELETE(self):
        self.forward()

    def read_body(self):
        if self.headers.get("Transfer-Encoding", "").lower() == "chunked":
            chunks = []
            while True:
                size_line = self.rfile.readline().strip()
                if not size_line:
                    continue
                size = int(size_line.split(b";", 1)[0], 16)
                if size == 0:
                    self.rfile.readline()
                    break
                chunks.append(self.rfile.read(size))
                self.rfile.read(2)
            return b"".join(chunks)
        length = int(self.headers.get("Content-Length", "0"))
        return self.rfile.read(length) if length else b""

    def selected_rule(self, method, path, key):
        with LOCK:
            for rule in RULES:
                if match(rule, method, path, key):
                    rule["remaining"] -= 1
                    return rule
        return None

    def forward(self):
        body = self.read_body()
        parsed = urlsplit(self.path)
        path = parsed.path + (("?" + parsed.query) if parsed.query else "")
        key = self.headers.get("Idempotency-Key", "")
        rule = self.selected_rule(self.command, parsed.path, key)
        request_event = event("request_received", method=self.command, path=parsed.path,
                              idempotencyKey=key, ruleId=(rule or {}).get("id"),
                              bodyLength=len(body), bodyPreview=body.decode(errors="replace")[:2000])
        if rule and rule.get("mode") == "hold_request":
            event("request_held", ruleId=rule.get("id"))
            while True:
                with LOCK:
                    released = rule.get("release", False)
                if released:
                    break
                time.sleep(0.05)

        headers = {k: v for k, v in self.headers.items()
                   if k.lower() in {"content-type", "accept", "x-organization-id",
                                   "idempotency-key", "x-correlation-id", "if-match"}}
        request = urllib.request.Request(TARGET + path, data=body or None,
                                         headers=headers, method=self.command)
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                status = response.status
                response_body = response.read()
                response_headers = dict(response.headers.items())
        except urllib.error.HTTPError as error:
            status = error.code
            response_body = error.read()
            response_headers = dict(error.headers.items())
        except Exception as error:
            event("forward_failed", ruleId=(rule or {}).get("id"), error=str(error))
            self.reply(502, {"error": "proxy_target_unavailable"})
            return

        event("remote_response_received", method=self.command, path=parsed.path,
              idempotencyKey=key, ruleId=(rule or {}).get("id"), status=status,
              bodyPreview=response_body.decode(errors="replace")[:2000])
        if rule and rule.get("mode") in {"hold_response", "drop_response"}:
            if rule.get("mode") == "hold_response":
                event("response_held", ruleId=rule.get("id"), status=status)
                while True:
                    with LOCK:
                        released = rule.get("release", False)
                    if released:
                        break
                    time.sleep(0.05)
            else:
                event("response_dropped", ruleId=rule.get("id"), status=status)
                self.reply(504, {"error": "test_response_dropped"})
                return
        self.send_response(status)
        for name, value in response_headers.items():
            if name.lower() not in {"connection", "transfer-encoding", "content-length"}:
                self.send_header(name, value)
        self.send_header("Content-Length", str(len(response_body)))
        self.end_headers()
        self.wfile.write(response_body)

    def reply(self, status, value):
        payload = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "8085"))), Handler).serve_forever()
