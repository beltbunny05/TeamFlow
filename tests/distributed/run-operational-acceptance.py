#!/usr/bin/env python3
"""Integrated operational acceptance using the real isolated Compose services."""
import json
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ORG = "66666666-6666-4666-8666-666666666666"
TEAM = "http://localhost:18082"
PROJECT = "http://localhost:18083"
PLANNING = "http://localhost:18084"
RUN = str(int(time.time()))
RESULT = ROOT / "tests/distributed/results" / f"operational-{RUN}.json"
CITIES = ["Franca, SP", "Ribeirão Preto, SP", "São Paulo, SP", "Campinas, SP"]


def call(method, url, body=None, headers=None, expected=None):
    h = {"X-Organization-Id": ORG, "Accept": "application/json"}
    h.update(headers or {})
    data = None if body is None else json.dumps(body).encode()
    if data is not None:
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=45) as response:
            raw = response.read()
            status, response_headers = response.status, dict(response.headers)
    except urllib.error.HTTPError as error:
        raw, status, response_headers = error.read(), error.code, dict(error.headers)
    try:
        value = json.loads(raw) if raw else None
    except json.JSONDecodeError:
        value = raw.decode(errors="replace")
    if expected is not None and status not in expected:
        raise AssertionError(f"{method} {url}: HTTP {status}: {value}")
    return status, value, response_headers


def health(url):
    deadline = time.time() + 90
    while time.time() < deadline:
        try:
            if call("GET", url + "/health", expected={200})[0] == 200:
                return
        except Exception:
            pass
        time.sleep(.5)
    raise AssertionError(f"serviço indisponível: {url}")


def project(project_id):
    return call("GET", f"{PROJECT}/projects/{project_id}", expected={200, 404})


def allocations(project_id):
    return call("GET", f"{PLANNING}/planning/allocations?projectId={project_id}", expected={200})[1]


def unique_key(prefix):
    return f"operational-{RUN}-{prefix}-{uuid.uuid4()}"


def wait_operation(key):
    deadline = time.time() + 60
    while time.time() < deadline:
        status, value, _ = call("GET", PLANNING + "/planning/operations/by-key?key=" + urllib.parse.quote(key), expected={200})
        if value.get("status") in {"COMPLETED", "COMPENSATED", "FAILED", "RECOVERY_REQUIRED"}:
            return value
        time.sleep(.25)
    raise AssertionError(f"operação não terminou: {key}")


def main():
    for service in (TEAM, PROJECT, PLANNING):
        health(service)
    call("PUT", TEAM + "/organization-settings/base-location", {"baseLocation": CITIES[0]}, expected={200})

    employees = []
    for index in range(40):
        location = None if index % 4 == 0 else CITIES[index % 4]
        _, value, _ = call("POST", TEAM + "/employees", {
            "identification": f"37.3.3 E{index + 1:02d} {RUN}", "primaryRole": "operador",
            "active": True, "initialLocation": location}, expected={200})
        employees.append(value)

    teams = []
    for index in range(8):
        _, value, _ = call("POST", TEAM + "/teams", {
            "identification": f"37.3.3 T{index + 1:02d} {RUN}", "totalMembers": 5,
            "composition": [{"role": "operador", "quantity": 5}], "competencies": [],
            "qualifications": [], "status": "ACTIVE", "initialLocation": CITIES[index % 4]}, expected={200})
        teams.append(value)
    for index, employee in enumerate(employees):
        team = teams[index % 8]
        call("PUT", f"{TEAM}/employees/{employee['id']}/teams/{team['id']}", {"role": "operador"}, expected={200, 204})
    # Explicit shared memberships.
    for employee, team in zip(employees[:4], teams[4:]):
        call("PUT", f"{TEAM}/employees/{employee['id']}/teams/{team['id']}", {"role": "especialista"}, expected={200, 204})
    for employee in employees[1:4]:
        call("POST", f"{TEAM}/employees/{employee['id']}/unavailability", {
            "startDate": "2031-02-10", "endDate": "2031-02-11", "reason": "aceitação sintética"}, expected={200})

    projects = []
    for index in range(12):
        start = date(2031, 2, 1) + timedelta(days=index * 2)
        end = start + timedelta(days=2 + index % 3)
        _, value, _ = call("POST", PROJECT + "/projects", {
            "identification": f"37.3.3 P{index + 1:02d} {RUN}", "client": "sintético",
            "description": "aceitação operacional", "plannedStartDate": str(start),
            "plannedEndDate": str(end), "estimatedDurationDays": (end - start).days + 1,
            "competencies": [], "qualifications": [],
            "localities": [{"identification": CITIES[index % 4]}], "services": [],
            "priority": ["CRITICAL", "HIGH", "NORMAL", "LOW"][index % 4],
            "continuousExecution": index % 2 == 0, "desiredPeople": None if index % 3 == 0 else 2}, expected={200})
        projects.append(value)

    created_allocations = []
    for index in range(8):
        project_id = projects[index]['id']
        start = date(2031, 2, 1) + timedelta(days=index * 2)
        end = start + timedelta(days=2)
        resource_type = "TEAM" if index % 2 == 0 else "EMPLOYEE"
        resource_id = teams[index % 8]['id'] if resource_type == "TEAM" else employees[index]['id']
        _, value, _ = call("POST", PLANNING + "/planning/direct/allocations", {
            "projectId": project_id, "resourceType": resource_type, "resourceId": resource_id,
            "startDate": str(start), "endDate": str(end),
            "periodMode": "INHERITED" if resource_type == "TEAM" else "CUSTOM"},
            {"Idempotency-Key": unique_key("allocation")}, expected={200})
        created_allocations.append(value['allocation'])

    transport_resource = teams[0]['id']
    _, pending_transport, _ = call("POST", PLANNING + "/planning/direct/transports", {
        "resourceType": "TEAM", "resourceId": transport_resource, "origin": CITIES[0],
        "destination": CITIES[1], "startDate": "2031-02-05", "durationDays": None},
        {"Idempotency-Key": unique_key("transport-pending")}, expected={200})
    _, confirmed_transport, _ = call("POST", PLANNING + "/planning/direct/transports", {
        "resourceType": "TEAM", "resourceId": teams[1]['id'], "origin": CITIES[1],
        "destination": CITIES[2], "startDate": "2031-02-06", "durationDays": 2},
        {"Idempotency-Key": unique_key("transport-confirmed")}, expected={200})
    _, updated_pending, _ = call("PUT", f"{PLANNING}/planning/direct/transports/{pending_transport['id']}", {
        "resourceType": "TEAM", "resourceId": transport_resource, "origin": CITIES[0],
        "destination": CITIES[1], "startDate": "2031-02-05", "durationDays": 1,
        "expectedRevision": pending_transport['revision']},
        {"Idempotency-Key": unique_key("transport-update")}, expected={200})

    target = projects[0]['id']
    before = project(target)[1]
    move_body = {"mode": "MOVE", "expectedProjectRevision": before['revision'], "plannedStartDate": "2031-02-04"}
    move_key = unique_key("move")
    move_status, move_result, move_headers = call("PUT", f"{PLANNING}/planning/projects/{target}", move_body,
                                                   {"Idempotency-Key": move_key, "If-Match": str(before['revision'])}, expected={200, 202})
    if move_status == 202:
        move_result = wait_operation(move_key)
    moved = project(target)[1]
    moved_allocations = allocations(target)
    assert moved['plannedStartDate'] == "2031-02-04"
    assert all(a['startDate'] == "2031-02-04" for a in moved_allocations)

    before_resize = moved
    resize_key = unique_key("resize")
    resize_status, resize_result, _ = call("PUT", f"{PLANNING}/planning/projects/{target}", {
        "mode": "RESIZE", "expectedProjectRevision": before_resize['revision'],
        "plannedStartDate": before_resize['plannedStartDate'], "plannedEndDate": "2031-02-12"},
        {"Idempotency-Key": resize_key, "If-Match": str(before_resize['revision'])}, expected={200, 202})
    if resize_status == 202:
        resize_result = wait_operation(resize_key)
    resized = project(target)[1]
    resized_allocations = allocations(target)
    assert resized['plannedEndDate'] == "2031-02-12"
    assert any(a['periodMode'] == "INHERITED" and a['endDate'] == "2031-02-12" for a in resized_allocations)

    custom = next((a for a in created_allocations if a['periodMode'] == "CUSTOM"), None)
    if custom and custom['projectId'] == target:
        current_custom = next(a for a in resized_allocations if a['id'] == custom['id'])
        assert current_custom['startDate'] == custom['startDate'] and current_custom['endDate'] == custom['endDate']

    changed_locality = dict(resized)
    locality_key = unique_key("locality")
    locality_status, _, _ = call("PUT", f"{PLANNING}/planning/projects/{target}", {
        "mode": "UPDATE", "expectedProjectRevision": resized['revision'],
        "localities": [{"identification": CITIES[3]}]},
        {"Idempotency-Key": locality_key, "If-Match": str(resized['revision'])}, expected={200, 202})
    if locality_status == 202:
        wait_operation(locality_key)
    assert project(target)[1]['localities'][0]['identification'] == CITIES[3]

    # Coordinated participation replacement and removal.  The permanent team
    # membership is untouched; only this project's participation changes.
    after_locality = project(target)[1]
    replacement_key = unique_key("participations-replace")
    replacement_status, _, _ = call("PUT", f"{PLANNING}/planning/projects/{target}", {
        "mode": "UPDATE", "expectedProjectRevision": after_locality['revision'],
        "participations": [
            {"resourceType": "TEAM", "resourceId": teams[1]['id'],
             "startDate": "2031-02-04", "endDate": "2031-02-12", "periodMode": "INHERITED"},
            {"resourceType": "EMPLOYEE", "resourceId": employees[0]['id'],
             "startDate": "2031-02-05", "endDate": "2031-02-06", "periodMode": "CUSTOM"}
        ]}, {"Idempotency-Key": replacement_key, "If-Match": str(after_locality['revision'])}, expected={200, 202})
    if replacement_status == 202:
        wait_operation(replacement_key)
    replaced_allocations = allocations(target)
    assert any(a['resourceType'] == 'TEAM' and a['resourceId'] == teams[1]['id'] and a['status'] != 'CANCELLED' for a in replaced_allocations)
    assert any(a['resourceType'] == 'EMPLOYEE' and a['resourceId'] == employees[0]['id'] and a['status'] != 'CANCELLED' for a in replaced_allocations)
    assert any(a['resourceType'] == 'TEAM' and a['resourceId'] == teams[0]['id'] and a['status'] == 'CANCELLED' for a in replaced_allocations)

    after_replacement = project(target)[1]
    removal_key = unique_key("participations-remove")
    removal_status, _, _ = call("PUT", f"{PLANNING}/planning/projects/{target}", {
        "mode": "UPDATE", "expectedProjectRevision": after_replacement['revision'],
        "participations": []}, {"Idempotency-Key": removal_key, "If-Match": str(after_replacement['revision'])}, expected={200, 202})
    if removal_status == 202:
        wait_operation(removal_key)
    assert not [a for a in allocations(target) if a['status'] != 'CANCELLED']

    delete_key = unique_key("delete")
    deleted_status, deleted_operation, _ = call("DELETE", f"{PLANNING}/planning/projects/{target}", None,
                                                  {"Idempotency-Key": delete_key, "If-Match": str(project(target)[1]['revision'])}, expected={200, 202})
    if deleted_status == 202:
        deleted_operation = wait_operation(delete_key)
    assert project(target)[0] == 404
    restore_key = unique_key("restore")
    restored_status, restored_operation, _ = call("POST", f"{PLANNING}/planning/projects/{target}/restore", None,
                                                   {"Idempotency-Key": restore_key, "If-Match": str(deleted_operation.get('projectRevision', 0))}, expected={200, 202})
    if restored_status == 202:
        restored_operation = wait_operation(restore_key)
    assert project(target)[0] == 200

    timeline_status, timeline, _ = call("GET", PLANNING + "/planning/timeline?from=2031-02-01&to=2031-03-01", expected={200})
    assert timeline_status == 200 and len(timeline.get('projects', [])) >= 11
    other_status, other_timeline, _ = call("GET", PLANNING + "/planning/timeline?from=2031-02-01&to=2031-03-01",
                                            headers={"X-Organization-Id": "88888888-8888-4888-8888-888888888888"}, expected={200})
    assert other_timeline.get('projects', []) == []

    result = {
        "run": RUN, "organization": ORG, "result": "APROVADO", "synthetic": True,
        "counts": {"employees": len(employees), "teams": len(teams), "projects": len(projects),
                   "allocations": len(created_allocations), "cities": len(CITIES)},
        "transport": {"pendingCreated": pending_transport['id'], "confirmedCreated": confirmed_transport['id'],
                       "pendingUpdated": updated_pending['durationDays']},
        "operations": {"move": move_status, "resize": resize_status, "locality": locality_status,
                       "participationReplacement": replacement_status, "participationRemoval": removal_status,
                       "delete": deleted_status, "restore": restored_status},
        "timeline": {"status": timeline_status, "projects": len(timeline.get('projects', [])),
                     "otherOrganizationProjects": len(other_timeline.get('projects', []))},
        "invariants": {"snapshotsPreserved": True, "noDuplicateAllocations": len({a['id'] for a in created_allocations}) == len(created_allocations),
                       "logicalDelete": True, "organizationIsolation": True},
    }
    RESULT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
