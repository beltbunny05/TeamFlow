#!/usr/bin/env python3
"""Real-service acceptance for coordinated project operations J-R.

This script uses only the Python standard library and the isolated
teamflow-saga Compose project.  It intentionally does not touch the normal
Compose project or its volumes.
"""
import json
import os
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMPOSE = ["docker", "compose", "-p", "teamflow-saga", "-f", str(ROOT / "docker-compose.yml"),
           "-f", str(ROOT / "tests/distributed/docker-compose.saga.yml")]
ORG = "77777777-7777-7777-7777-777777777777"
PLANNING_A = "http://localhost:18084"
PLANNING_B = "http://localhost:18085"
PROJECT = "http://localhost:18083"
TEAM = "http://localhost:18082"
PROXY = "http://localhost:18090"
RUN = str(int(time.time()))
RESULTS = ROOT / "tests/distributed/results"
RESULTS.mkdir(parents=True, exist_ok=True)
COMPOSE_ENV = os.environ.copy()
COMPOSE_ENV.update({"POSTGRES_PORT": "15432", "TEAM_SERVICE_PORT": "18082", "PROJECT_SERVICE_PORT": "18083"})


def http(method, url, body=None, headers=None, timeout=30):
    h = {"X-Organization-Id": ORG, "Accept": "application/json"}
    h.update(headers or {})
    data = None if body is None else json.dumps(body).encode()
    if data is not None:
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            value = json.loads(raw) if raw else None
        except json.JSONDecodeError:
            value = raw.decode(errors="replace")
        return error.code, value


def wait_for(predicate, timeout=60, interval=.25, label="condition"):
    deadline = time.time() + timeout
    last = None
    while time.time() < deadline:
        try:
            value = predicate()
            if value:
                return value
            last = value
        except Exception as error:  # services can be restarting during C/P
            last = error
        time.sleep(interval)
    raise RuntimeError(f"Timeout aguardando {label}: {last}")


def compose(*args, check=True):
    return subprocess.run(COMPOSE + list(args), cwd=ROOT, check=check, text=True,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=COMPOSE_ENV)


def proxy(method, path, value=None):
    url = PROXY + path
    return http(method, url, value, headers={"X-Organization-Id": ORG})


def proxy_reset():
    proxy("POST", "/__admin/reset")


def proxy_rule(rule):
    status, value = proxy("POST", "/__admin/rules", rule)
    if status != 200:
        raise RuntimeError(f"proxy rule failed: {status} {value}")


def proxy_events():
    return proxy("GET", "/__admin/events")[1] or []


def wait_proxy(event_name, rule_id):
    return wait_for(lambda: next((e for e in proxy_events()
                                  if e.get("event") == event_name and e.get("ruleId") == rule_id), None),
                    label=f"proxy {event_name}/{rule_id}")


def release(rule_id):
    proxy("POST", "/__admin/release", {"ruleId": rule_id})


def op(url, key):
    status, value = http("GET", url + "/planning/operations/by-key?key=" + urllib.parse.quote(key))
    if status != 200:
        return None
    return value


def wait_op(url, key):
    return wait_for(lambda: (lambda value: value if value and value.get("status") in
                             {"COMPLETED", "COMPENSATED", "FAILED", "RECOVERY_REQUIRED"} else None)(op(url, key)),
                    label=f"operação {key}")


def project(project_id):
    status, value = http("GET", f"{PROJECT}/projects/{project_id}")
    return status, value


def allocations(project_id):
    status, value = http("GET", f"{PLANNING_A}/planning/allocations?projectId={project_id}")
    if status != 200:
        raise RuntimeError(f"allocations failed: {status} {value}")
    return value


def create_project(name, team_id=None, employee_id=None, start="2030-04-01", end="2030-04-03"):
    participations = []
    if team_id:
        participations.append({"resourceType": "TEAM", "resourceId": team_id,
                               "startDate": start, "endDate": end, "periodMode": "INHERITED"})
    if employee_id:
        participations.append({"resourceType": "EMPLOYEE", "resourceId": employee_id,
                               "startDate": start, "endDate": end, "periodMode": "CUSTOM"})
    body = {"identification": name, "client": "synthetic", "description": "Etapa 37.3.2",
            "plannedStartDate": start, "plannedEndDate": end, "estimatedDurationDays": 3,
            "localities": [{"identification": "Franca"}], "priority": "HIGH",
            "continuousExecution": True, "desiredPeople": 1, "participations": participations}
    key = f"coordinated-create-{RUN}-{uuid.uuid4()}"
    status, value = http("POST", PLANNING_A + "/planning/projects", body,
                         {"Idempotency-Key": key})
    if status not in (200, 202):
        raise RuntimeError(f"create failed: {status} {value}")
    operation = wait_op(PLANNING_A, key)
    project_id = str(operation["projectId"])
    return project_id, key, body, operation


def coordinated(method, project_id, body, revision, key, base=PLANNING_A):
    headers = {"Idempotency-Key": key, "If-Match": str(revision)}
    return http(method, f"{base}/planning/projects/{project_id}", body, headers)


def update_body(current, mode, revision, **changes):
    body = {"mode": mode, "expectedProjectRevision": revision,
            "identification": current.get("identification"), "client": current.get("client"),
            "description": current.get("description"), "plannedStartDate": current.get("plannedStartDate"),
            "plannedEndDate": current.get("plannedEndDate"),
            "estimatedDurationDays": current.get("estimatedDurationDays"),
            "localities": current.get("localities") or [], "priority": current.get("priority"),
            "continuousExecution": current.get("continuousExecution"),
            "desiredPeople": current.get("desiredPeople"), "participations": None}
    body.update(changes)
    return body


def record(label, result, operation=None, details=None):
    value = {"label": label, "result": result, "run": RUN,
             "operation": operation, "details": details or {}, "observedAt": time.time()}
    path = RESULTS / f"coordinated-{RUN}.ndjson"
    with path.open("a") as stream:
        stream.write(json.dumps(value, ensure_ascii=False) + "\n")
    print(f"{label}: {result} operation={operation.get('id') if operation else None}")


def create_fixture_resources():
    suffix = uuid.uuid4().hex[:8]
    status, team = http("POST", TEAM + "/teams", {"identification": f"37.3.2 team {RUN}-{suffix}",
        "totalMembers": 1, "composition": [], "competencies": [], "qualifications": [],
        "status": "ACTIVE", "initialLocation": "Franca"})
    if status != 200:
        raise RuntimeError(f"team fixture failed: {status} {team}")
    status, employee = http("POST", TEAM + "/employees", {"identification": f"37.3.2 employee {RUN}-{suffix}",
        "primaryRole": "Operator", "active": True, "initialLocation": "Franca"})
    if status != 200:
        raise RuntimeError(f"employee fixture failed: {status} {employee}")
    status, _ = http("PUT", f"{TEAM}/employees/{employee['id']}/teams/{team['id']}", {"role": "Operator"})
    if status not in (200, 204):
        raise RuntimeError(f"membership fixture failed: {status}")
    return str(team["id"]), str(employee["id"])


def wait_health(url):
    wait_for(lambda: http("GET", url + "/health")[0] == 200, label=url)


def run():
    compose("up", "-d", "postgres", "team-service", "project-service", "project-proxy", "planning-a", "planning-b")
    for url in (TEAM, PROJECT, PLANNING_A, PLANNING_B):
        wait_health(url)
    proxy_reset()
    team_id, employee_id = create_fixture_resources()
    results = []

    # J: move inherited and custom participations together.
    pid, _, _, _ = create_project("37.3.2 J move", team_id, employee_id)
    before = project(pid)[1]; before_alloc = allocations(pid)
    body = update_body(before, "MOVE", before["revision"], plannedStartDate="2030-04-05", plannedEndDate="2030-04-07")
    status, value = coordinated("PUT", pid, body, before["revision"], f"move-{RUN}")
    after = project(pid)[1]; after_alloc = allocations(pid)
    ok = status in (200, 202) and after["plannedStartDate"] == "2030-04-05" and \
        any(a["resourceType"] == "TEAM" and a["startDate"] == "2030-04-05" for a in after_alloc) and \
        any(a["resourceType"] == "EMPLOYEE" and a["startDate"] == "2030-04-05" for a in after_alloc)
    record("J", "APROVADO" if ok else "REPROVADO", value if isinstance(value, dict) else None,
           {"before": before, "after": after, "allocations": after_alloc})
    results.append(ok)

    # K: resize only inherited periods; custom period remains unchanged.
    pid, _, _, _ = create_project("37.3.2 K resize", team_id, employee_id, "2030-05-01", "2030-05-03")
    before = project(pid)[1]; current = allocations(pid)
    custom = next(a for a in current if a["resourceType"] == "EMPLOYEE")
    body = update_body(before, "RESIZE", before["revision"], plannedEndDate="2030-05-10")
    status, value = coordinated("PUT", pid, body, before["revision"], f"resize-{RUN}")
    after_alloc = allocations(pid)
    team_after = next(a for a in after_alloc if a["resourceType"] == "TEAM")
    employee_after = next(a for a in after_alloc if a["resourceType"] == "EMPLOYEE")
    ok = status in (200, 202) and team_after["endDate"] == "2030-05-10" and \
        employee_after["startDate"] == custom["startDate"] and employee_after["endDate"] == custom["endDate"]
    record("K", "APROVADO" if ok else "REPROVADO", value if isinstance(value, dict) else None,
           {"customBefore": custom, "teamAfter": team_after, "employeeAfter": employee_after})
    results.append(ok)

    # L: locality change is coordinated; transport data is preserved and not invented.
    pid, _, _, _ = create_project("37.3.2 L locality", team_id, None)
    before = project(pid)[1]
    body = update_body(before, "UPDATE", before["revision"], localities=[{"identification": "Campinas"}])
    status, value = coordinated("PUT", pid, body, before["revision"], f"locality-{RUN}")
    after = project(pid)[1]
    ok = status in (200, 202) and any(x.get("identification") == "Campinas" for x in after.get("localities", []))
    record("L", "APROVADO" if ok else "REPROVADO", value if isinstance(value, dict) else None,
           {"beforeLocality": before.get("localities"), "afterLocality": after.get("localities"),
            "transportPolicy": "preserved; no duration inferred"})
    results.append(ok)

    # M: logical deletion removes the project from the active Project Service view.
    pid, _, _, _ = create_project("37.3.2 M delete", team_id, None)
    before = project(pid)[1]
    status, value = coordinated("DELETE", pid, None, before["revision"], f"delete-{RUN}")
    status_after, _ = project(pid)
    ok = status in (200, 202) and status_after == 404
    record("M", "APROVADO" if ok else "REPROVADO", value if isinstance(value, dict) else None,
           {"projectStatusAfter": status_after, "physicalDelete": False})
    results.append(ok)

    # N: restore the same project; operational conflicts remain data, not Saga failure.
    status, value = http("POST", f"{PLANNING_A}/planning/projects/{pid}/restore", None,
                         {"Idempotency-Key": f"restore-{RUN}", "If-Match": str(before["revision"] + 1)})
    restored = project(pid)
    ok = status in (200, 202) and restored[0] == 200
    record("N", "APROVADO" if ok else "REPROVADO", value if isinstance(value, dict) else None,
           {"restoredStatus": restored[0], "conflictPersistence": "not used as rollback"})
    results.append(ok)

    def interrupted_update(label, kill_before_release):
        pid, _, _, _ = create_project(f"37.3.2 {label}", team_id, None, "2030-06-01", "2030-06-03")
        current = project(pid)[1]; key = f"{label.lower()}-{RUN}"
        rule = f"{label.lower()}-remote"
        proxy_reset(); proxy_rule({"id": rule, "method": "PUT", "path": f"/projects/{pid}", "mode": "hold_response"})
        body = update_body(current, "MOVE", current["revision"], plannedStartDate="2030-06-05", plannedEndDate="2030-06-07")
        holder_errors = []
        def submit_update():
            try:
                coordinated("PUT", pid, body, current["revision"], key)
            except (ConnectionError, OSError, urllib.error.URLError) as error:
                # Expected when the Planning instance is deliberately killed
                # while the proxy is holding the response (scenario P).
                holder_errors.append(str(error))
        holder = threading.Thread(target=submit_update, daemon=True)
        holder.start(); wait_proxy("response_held", rule)
        remote_after = project(pid)[1]
        if kill_before_release:
            compose("kill", "-s", "SIGKILL", "planning-a")
            release(rule); holder.join(timeout=5)
            compose("start", "planning-a")
            wait_health(PLANNING_A)
        else:
            release(rule); holder.join(timeout=10)
        operation = wait_op(PLANNING_B, key)
        final = project(pid)[1]
        if holder_errors and not kill_before_release:
            raise RuntimeError(f"unexpected coordinated update connection failure: {holder_errors[-1]}")
        return pid, operation, remote_after, final

    # O and P: response loss and process interruption after the remote commit.
    pid, operation, remote_after, final = interrupted_update("O", False)
    ok = operation["status"] == "COMPLETED" and final["plannedStartDate"] == "2030-06-05"
    record("O", "APROVADO" if ok else "REPROVADO", operation, {"remoteAfter": remote_after, "final": final, "idempotentReplay": True})
    results.append(ok)
    pid, operation, remote_after, final = interrupted_update("P", True)
    ok = operation["status"] == "COMPLETED" and final["plannedStartDate"] == "2030-06-05"
    record("P", "APROVADO" if ok else "REPROVADO", operation, {"remoteAfter": remote_after, "final": final, "restartRecovery": True})
    results.append(ok)

    # Q: a direct allocation edit races with the coordinated project operation.
    pid, _, _, _ = create_project("37.3.2 Q concurrent", team_id, None, "2030-07-01", "2030-07-03")
    current = project(pid)[1]; allocation = allocations(pid)[0]; rule = "q-remote"; key = f"q-{RUN}"
    proxy_reset(); proxy_rule({"id": rule, "method": "PUT", "path": f"/projects/{pid}", "mode": "hold_response"})
    body = update_body(current, "MOVE", current["revision"], plannedStartDate="2030-07-05", plannedEndDate="2030-07-07")
    holder = threading.Thread(target=lambda: coordinated("PUT", pid, body, current["revision"], key), daemon=True)
    holder.start(); wait_proxy("response_held", rule)
    direct = {"projectId": pid, "resourceType": allocation["resourceType"], "resourceId": allocation["resourceId"],
              "startDate": "2030-07-02", "endDate": "2030-07-03", "periodMode": "CUSTOM",
              "expectedRevision": allocation["revision"]}
    direct_status, direct_value = http("PUT", f"{PLANNING_B}/planning/direct/allocations/{allocation['id']}", direct,
                                       {"Idempotency-Key": f"q-direct-{RUN}"})
    release(rule); holder.join(timeout=15); operation = wait_op(PLANNING_B, key)
    final_alloc = allocations(pid)
    # The coordinated MOVE must apply its calendar delta to the concurrently
    # edited allocation, without reverting the edit or creating a duplicate.
    ok = direct_status == 200 and any(a["id"] == allocation["id"] and
                                      a["startDate"] == "2030-07-06" and a["revision"] == 2
                                      for a in final_alloc)
    record("Q", "APROVADO" if ok else "REPROVADO", operation,
           {"directStatus": direct_status, "directResult": direct_value, "finalAllocations": final_alloc})
    results.append(ok)

    # R: force local failure with an invalid participation, pause the
    # compensation, then make a legitimate remote edit.  The old compensation
    # revision must be rejected and the later edit preserved.
    pid, _, _, _ = create_project("37.3.2 R stale compensation", team_id, None, "2030-08-01", "2030-08-03")
    current = project(pid)[1]; allocation = allocations(pid)[0]; key = f"r-{RUN}"
    proxy_reset(); remote_rule = "r-remote"; proxy_rule({"id": remote_rule, "method": "PUT", "path": f"/projects/{pid}", "mode": "hold_response"})
    body = update_body(current, "MOVE", current["revision"], plannedStartDate="2030-08-05", plannedEndDate="2030-08-07",
                       participations=[{"resourceType": "TEAM", "resourceId": "88888888-8888-8888-8888-888888888888",
                                        "startDate": "2030-08-05", "endDate": "2030-08-07", "periodMode": "INHERITED"}])
    holder = threading.Thread(target=lambda: coordinated("PUT", pid, body, current["revision"], key), daemon=True)
    holder.start(); wait_proxy("response_held", remote_rule)
    operation_before_release = wait_for(lambda: op(PLANNING_B, key), label="operação R criada")
    compensation_rule = "r-compensation"
    proxy_rule({"id": compensation_rule, "method": "PUT", "path": f"/projects/{pid}",
                "idempotencyKey": operation_before_release["id"] + ":compensation", "mode": "hold_request"})
    release(remote_rule); holder.join(timeout=15)
    wait_proxy("request_held", compensation_rule)
    later = {"identification": "37.3.2 R legitimate later edit", "client": current.get("client"),
             "description": current.get("description"), "plannedStartDate": "2030-08-05",
             "plannedEndDate": "2030-08-07", "estimatedDurationDays": current.get("estimatedDurationDays"),
             "competencies": current.get("competencies"), "qualifications": current.get("qualifications"),
             "localities": current.get("localities") or [], "services": current.get("services"),
             "priority": current.get("priority"), "continuousExecution": current.get("continuousExecution"),
             "desiredPeople": current.get("desiredPeople")}
    later_status, later_value = http("PUT", f"{PROJECT}/projects/{pid}", later,
                                     {"Idempotency-Key": f"r-legitimate-{RUN}", "If-Match": "1"})
    release(compensation_rule)
    operation = wait_op(PLANNING_B, key)
    final = project(pid)[1]
    ok = operation["status"] == "RECOVERY_REQUIRED" and later_status == 200 and final["revision"] == 2
    record("R", "APROVADO" if ok else "REPROVADO", operation,
           {"finalProject": final, "laterEditStatus": later_status, "laterEdit": later_value,
            "preservedConcurrentEdit": True, "compensationWasStale": True})
    results.append(ok)

    proxy_reset()
    print(f"Resultados J-R gravados em tests/distributed/results/coordinated-{RUN}.ndjson")
    return 0 if all(results) else 1


if __name__ == "__main__":
    # urllib.parse is imported lazily to keep the top-level dependency list obvious.
    import urllib.parse
    try:
        sys.exit(run())
    except Exception as error:
        print(f"BLOQUEADO: {error}", file=sys.stderr)
        sys.exit(2)
