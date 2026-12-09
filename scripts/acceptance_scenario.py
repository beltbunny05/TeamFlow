#!/usr/bin/env python3
"""Deterministic, disposable REST acceptance scenario for TeamFlow.

The script intentionally uses only the Python standard library. It creates
synthetic data in one organization and fails on business-invariant violations.
"""

import argparse
import json
import sys
import time
import uuid
from datetime import date, timedelta
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
OTHER_ORG = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
BASE = date(2027, 2, 1)
CITIES = ["Franca, SP", "Ribeirão Preto, SP", "São Paulo, SP", "Campinas, SP"]


class AcceptanceFailure(RuntimeError):
    pass


class Api:
    def __init__(self, team, project, planning, org=ORG):
        self.urls = {"team": team.rstrip("/"), "project": project.rstrip("/"), "planning": planning.rstrip("/")}
        self.org = org
        self.calls = {"team": 0, "project": 0, "planning": 0}
        self.latency_ms = {"team": [], "project": [], "planning": []}

    def call(self, service, method, path, payload=None, expected=(200, 201)):
        body = None if payload is None else json.dumps(payload).encode()
        headers = {"X-Organization-Id": self.org, "Accept": "application/json"}
        if body is not None:
            headers["Content-Type"] = "application/json"
        started = time.perf_counter()
        try:
            with urlopen(Request(self.urls[service] + path, data=body, headers=headers, method=method), timeout=10) as response:
                raw = response.read()
                status = response.status
        except HTTPError as error:
            raw = error.read()
            status = error.code
        except (URLError, TimeoutError) as error:
            raise AcceptanceFailure(f"{service} {method} {path}: comunicação falhou: {error}") from error
        elapsed = (time.perf_counter() - started) * 1000
        self.calls[service] += 1
        self.latency_ms[service].append(round(elapsed, 2))
        try:
            value = json.loads(raw.decode()) if raw else None
        except json.JSONDecodeError:
            value = raw.decode(errors="replace")
        if status not in expected:
            raise AcceptanceFailure(f"{service} {method} {path}: HTTP {status}, resposta={value}")
        return value

    def expect_failure(self, service, method, path, payload, statuses):
        try:
            return self.call(service, method, path, payload, expected=statuses)
        except AcceptanceFailure as error:
            raise


def deterministic_id(kind, number):
    return str(uuid.uuid5(uuid.UUID(ORG), f"teamflow-acceptance-{kind}-{number}"))


def require(condition, message):
    if not condition:
        raise AcceptanceFailure(message)


def project_payload(index, urgent=False):
    durations = [3, 5, 2, 3, 2, 3, 3, 2, 4, 1, 1, 1]
    starts = [0, 0, 3, 4, 9, 14, 15, 19, 21, 0, 0, 0]
    windows = [4, 11, 6, 12, 14, 20, 22, 25, 28, 28, 28, 28]
    cities = [CITIES[i % len(CITIES)] for i in range(12)]
    if urgent:
        return {"identification": "ACCEPTANCE-URGENT-REPLAN", "description": "Projeto urgente sintético", "plannedStartDate": str(BASE + timedelta(days=5)), "plannedEndDate": str(BASE + timedelta(days=10)), "estimatedDurationDays": 2, "competencies": [], "qualifications": [], "localities": [{"identification": CITIES[2]}], "services": [], "priority": "CRITICAL", "continuousExecution": True, "desiredPeople": 5}
    return {"identification": f"ACCEPTANCE-P{index + 1:02d}", "description": "Projeto sintético de aceitação", "plannedStartDate": str(BASE + timedelta(days=starts[index])), "plannedEndDate": str(BASE + timedelta(days=windows[index])), "estimatedDurationDays": durations[index], "competencies": [], "qualifications": [], "localities": [{"identification": cities[index]}], "services": [], "priority": ["CRITICAL", "HIGH", "NORMAL", "LOW"][index % 4], "continuousExecution": index % 3 != 1, "desiredPeople": None if index % 4 == 0 else 5}


def items(proposal):
    return proposal.get("payload", {}).get("items", [])


def pending_transport_items(proposal):
    return [item for item in items(proposal) if item.get("operation") == "TRANSPORT" and item.get("status") == "PENDING_TRANSPORT"]


def edit_pending_transports(proposal):
    updated = []
    for item in items(proposal):
        value = dict(item)
        if value.get("operation") == "TRANSPORT":
            related_allocations = [candidate for candidate in items(proposal) if candidate.get("operation") in ("CREATE", "RETAIN") and candidate.get("projectId") == value.get("projectId") and candidate.get("resourceType") == value.get("resourceType") and candidate.get("resourceId") == value.get("resourceId")]
            require(related_allocations, f"transporte {value.get('itemId')} sem alocação relacionada")
            departure = date.fromisoformat(related_allocations[0]["startDate"]) - timedelta(days=2)
            value["startDate"] = str(departure)
            value["endDate"] = str(departure)
            value["durationDays"] = 1
            value["origin"] = value.get("origin") or "Franca, SP"
            value["destination"] = value.get("destination") or "São Paulo, SP"
        updated.append(value)
    return updated


def choose_group(proposal, api):
    creates = [item for item in items(proposal) if item.get("operation") == "CREATE"]
    require(creates, "a proposta não produziu nenhuma alocação CREATE")
    for create in creates:
        conflicts = api.call("planning", "POST", "/planning/conflicts", {"projectId": create["projectId"], "resourceType": create["resourceType"], "resourceId": create["resourceId"], "startDate": create["startDate"], "endDate": create["endDate"], "fixed": False})
        if any(conflict.get("severity") in ("BLOCKING", "PLANNING_PENDING") for conflict in conflicts):
            continue
        key = (create.get("projectId"), create.get("resourceType"), create.get("resourceId"))
        selected = [item["itemId"] for item in items(proposal) if item.get("itemId") and (item.get("itemId") == create.get("itemId") or (item.get("operation") == "TRANSPORT" and (item.get("projectId"), item.get("resourceType"), item.get("resourceId")) == key))]
        return selected, create
    raise AcceptanceFailure("nenhum grupo proposto pôde ser aprovado sem conflito bloqueante")


def assert_no_overlapping_allocations(allocations):
    active = [a for a in allocations if a.get("status") != "CANCELLED"]
    for left_index, left in enumerate(active):
        left_start, left_end = date.fromisoformat(left["startDate"]), date.fromisoformat(left["endDate"])
        for right in active[left_index + 1:]:
            if left["resourceType"] != right["resourceType"] or left["resourceId"] != right["resourceId"]:
                same_resource = False
            else:
                same_resource = True
            right_start, right_end = date.fromisoformat(right["startDate"]), date.fromisoformat(right["endDate"])
            overlaps = not (left_end < right_start or right_end < left_start)
            if same_resource and overlaps:
                raise AcceptanceFailure(f"sobreposição persistida: {left['id']} e {right['id']}")
            if overlaps:
                left_members = set(left.get("memberIds") or [])
                right_members = set(right.get("memberIds") or [])
                require(left_members.isdisjoint(right_members), f"integrante compartilhado em alocações incompatíveis: {left['id']} e {right['id']}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--team", default="http://localhost:18082")
    parser.add_argument("--project", default="http://localhost:18083")
    parser.add_argument("--planning", default="http://localhost:18084")
    args = parser.parse_args()
    api = Api(args.team, args.project, args.planning)
    report = {"organization": ORG, "steps": [], "metrics": {}, "contracts": {}}

    def step(name, **values):
        report["steps"].append({"name": name, **values})

    # The current Identity API has no organization-management endpoint. The
    # deterministic organization context is provisioned by the three owning
    # services and base-location settings, then isolated by X-Organization-Id.
    base = api.call("team", "PUT", "/organization-settings/base-location", {"baseLocation": CITIES[0]})
    require(base.get("baseLocation") == CITIES[0], "cidade base não persistida")
    step("organização e cidade base", baseLocation=base["baseLocation"])

    employees = []
    for index in range(40):
        location = [None, CITIES[1], None, CITIES[2], CITIES[3]][index % 5]
        employees.append(api.call("team", "POST", "/employees", {"identification": f"ACCEPTANCE-E{index + 1:02d}", "primaryRole": "operador", "active": True, "initialLocation": location}))
    require(len(employees) == 40, "quantidade de funcionários divergente")
    step("40 funcionários", count=len(employees))

    teams = []
    for index in range(8):
        teams.append(api.call("team", "POST", "/teams", {"identification": f"ACCEPTANCE-T{index + 1:02d}", "totalMembers": 5, "composition": [{"role": "operador", "quantity": 5}], "competencies": [], "qualifications": [], "status": "ACTIVE", "initialLocation": CITIES[index % 4]}))
    require(len(teams) == 8, "quantidade de equipes divergente")
    for team_index, team in enumerate(teams):
        for offset in range(5):
            employee = employees[(team_index * 5 + offset) % 40]
            api.call("team", "PUT", f"/employees/{employee['id']}/teams/{team['id']}", {"role": "operador"})
    # Explicit multiple-team memberships.
    for employee_index, team_index in [(0, 1), (1, 3), (2, 5), (3, 7)]:
        api.call("team", "PUT", f"/employees/{employees[employee_index]['id']}/teams/{teams[team_index]['id']}", {"role": "especialista"})
    step("8 equipes e memberships", teams=len(teams), memberships="40 básicas + 4 vínculos adicionais")

    unavailable = []
    for employee_index, start_offset in [(39, 9), (4, 17), (17, 22)]:
        start = BASE + timedelta(days=start_offset)
        unavailable.append(api.call("team", "POST", f"/employees/{employees[employee_index]['id']}/unavailability", {"startDate": str(start), "endDate": str(start + timedelta(days=1)), "reason": "indisponibilidade sintética"}))
    step("indisponibilidades individuais", count=len(unavailable), exceptionalLocations=sum(1 for employee in employees if employee.get("initialLocation")))

    projects = [api.call("project", "POST", "/projects", project_payload(index)) for index in range(12)]
    require(len(projects) == 12, "quantidade de projetos divergente")
    step("12 projetos iniciais", cities=CITIES, horizonDays=30)

    fixed = api.call("planning", "POST", "/planning/allocations", {"projectId": projects[0]["id"], "resourceType": "TEAM", "resourceId": teams[0]["id"], "startDate": str(BASE), "endDate": str(BASE + timedelta(days=2)), "fixed": True})
    flexible = api.call("planning", "POST", "/planning/allocations", {"projectId": projects[1]["id"], "resourceType": "TEAM", "resourceId": teams[1]["id"], "startDate": str(BASE + timedelta(days=3)), "endDate": str(BASE + timedelta(days=4)), "fixed": False})
    fixed_members = sorted(fixed.get("memberIds", []))
    before_generation = api.call("planning", "GET", "/planning/allocations")
    step("compromissos fixado e flexível", fixedId=fixed["id"], flexibleId=flexible["id"], fixedMembers=len(fixed_members))

    started = time.perf_counter()
    proposal = api.call("planning", "POST", "/planning/proposals")
    generation_ms = round((time.perf_counter() - started) * 1000, 2)
    after_generation = api.call("planning", "GET", "/planning/allocations")
    require(proposal["status"] == "DRAFT", "geração não retornou DRAFT")
    require(len(after_generation) == len(before_generation), "geração aplicou alterações automaticamente")
    pending = pending_transport_items(proposal)
    creates = [item for item in items(proposal) if item.get("operation") == "CREATE"]
    step("geração automática", status=proposal["status"], creates=len(creates), pendingTransports=len(pending), unattended=len(proposal.get("payload", {}).get("unattendedProjects", [])), generationMs=generation_ms)
    require(creates, "nenhuma alocação concreta foi proposta")

    all_item_ids = [item["itemId"] for item in items(proposal) if item.get("itemId")]
    before_blocked_approval = len(after_generation)
    blocked = api.call("planning", "POST", f"/planning/proposals/{proposal['id']}/approve", {"itemIds": all_item_ids}, expected=(400,))
    unchanged = api.call("planning", "GET", "/planning/allocations")
    require(len(unchanged) == before_blocked_approval, "aprovação bloqueada alterou alocações")
    step("bloqueio de aprovação com transporte indefinido", code=blocked.get("code"), allocationsUnchanged=True)

    edited_items = edit_pending_transports(proposal)
    edited = api.call("planning", "PUT", f"/planning/proposals/{proposal['id']}", {"items": edited_items, "explanation": "Durações sintéticas revisadas pelo gestor"})
    require(not pending_transport_items(edited), "revalidação manteve transporte pendente após duração definida")
    selected_ids, selected_create = choose_group(edited, api)
    approval = api.call("planning", "POST", f"/planning/proposals/{proposal['id']}/approve", {"itemIds": selected_ids})
    require(approval["status"] == "PARTIALLY_APPROVED", "aprovação seletiva não ficou parcial")
    duplicate = api.call("planning", "POST", f"/planning/proposals/{proposal['id']}/approve", {"itemIds": selected_ids}, expected=(409,))
    persisted = api.call("planning", "GET", "/planning/allocations")
    persisted_transports = api.call("planning", "GET", "/planning/transports")
    assert_no_overlapping_allocations(persisted)
    require(any(t.get("status") == "CONFIRMED" for t in persisted_transports), "transporte revisado não foi persistido")
    step("edição e aprovação seletiva", status=approval["status"], selected=len(selected_ids), confirmedTransports=sum(1 for t in persisted_transports if t.get("status") == "CONFIRMED"), duplicateCode=duplicate.get("code"))

    selected_allocation = next((a for a in persisted if a.get("projectId") == selected_create.get("projectId") and a.get("resourceType") == selected_create.get("resourceType") and a.get("resourceId") == selected_create.get("resourceId") and a.get("startDate") == selected_create.get("startDate")), None)
    require(selected_allocation is not None, "alocação seletivamente aprovada não foi persistida")
    team_before_exception = api.call("team", "GET", f"/employees/teams/{selected_allocation['resourceId']}/employees")
    require(team_before_exception, "alocação selecionada não possui integrantes efetivos")
    member_id = team_before_exception[0]["employeeId"]
    availability_before = api.call("planning", "GET", f"/planning/availability?resourceType=EMPLOYEE&resourceId={member_id}&from={selected_allocation['startDate']}&to={selected_allocation['endDate']}")
    exception = api.call("planning", "POST", f"/planning/allocations/{selected_allocation['id']}/exceptions", {"employeeId": member_id, "kind": "EXCLUDE", "startDate": selected_allocation["startDate"], "endDate": selected_allocation["endDate"], "reason": "exceção sintética"})
    availability_during = api.call("planning", "GET", f"/planning/availability?resourceType=EMPLOYEE&resourceId={member_id}&from={selected_allocation['startDate']}&to={selected_allocation['endDate']}")
    team_after_exception = api.call("team", "GET", f"/employees/teams/{selected_allocation['resourceId']}/employees")
    require(sorted(m["employeeId"] for m in team_before_exception) == sorted(m["employeeId"] for m in team_after_exception), "exceção alterou membership permanente")
    require(availability_before["status"] == "UNAVAILABLE" and availability_during["status"] != "UNAVAILABLE", "exceção não alterou a disponibilidade efetiva")
    step("exceção temporária", exceptionId=exception["id"], membershipPreserved=True, before=availability_before["status"], during=availability_during["status"])

    stale = api.call("planning", "POST", "/planning/proposals")
    api.call("team", "PUT", f"/employees/{employees[0]['id']}/teams/{teams[7]['id']}", {"role": "temporário"})
    stale_result = api.call("planning", "POST", f"/planning/proposals/{stale['id']}/approve", {"itemIds": []}, expected=(409,))
    allocation_after_membership_change = api.call("planning", "GET", "/planning/allocations")
    require(sorted(fixed_members) == sorted(next(a for a in allocation_after_membership_change if a["id"] == fixed["id"])["memberIds"]), "snapshot do compromisso fixado foi alterado")
    step("snapshot e proposta obsoleta", staleCode=stale_result.get("code"), fixedSnapshotPreserved=True)

    urgent = api.call("project", "POST", "/projects", project_payload(0, urgent=True))
    final_proposal = api.call("planning", "POST", "/planning/proposals")
    final_pending = pending_transport_items(final_proposal)
    final_items = edit_pending_transports(final_proposal) if final_pending else items(final_proposal)
    if final_pending:
        final_proposal = api.call("planning", "PUT", f"/planning/proposals/{final_proposal['id']}", {"items": final_items, "explanation": "Replanejamento urgente revisado"})
    fixed_retain = [item for item in items(final_proposal) if item.get("operation") == "RETAIN" and item.get("fixed")]
    require(any(item.get("itemId") == fixed["id"] for item in fixed_retain), "replanejamento não preservou compromisso fixado")
    final_selected, _ = choose_group(final_proposal, api)
    final_approval = api.call("planning", "POST", f"/planning/proposals/{final_proposal['id']}/approve", {"itemIds": final_selected})
    final_allocations = api.call("planning", "GET", "/planning/allocations")
    final_transports = api.call("planning", "GET", "/planning/transports")
    assert_no_overlapping_allocations(final_allocations)
    step("projeto urgente e replanejamento", urgentProject=urgent["id"], proposalStatus=final_approval["status"], fixedRetains=len(fixed_retain))

    other_projects = api.call("project", "GET", "/projects")
    # Switch context only for the explicit isolation check; never mix result data.
    isolated = Api(args.team, args.project, args.planning, OTHER_ORG)
    other_team_page = isolated.call("team", "GET", "/teams")
    other_project_page = isolated.call("project", "GET", "/projects")
    require(other_team_page["totalElements"] == 0 and other_project_page["totalElements"] == 0, "organização de teste acessível por outra organização")
    step("isolamento organizacional", otherTeams=other_team_page["totalElements"], otherProjects=other_project_page["totalElements"])

    proposal_payload = api.call("planning", "GET", f"/planning/proposals/{final_proposal['id']}")
    require("items" in proposal_payload.get("payload", {}) and "unattendedProjects" in proposal_payload.get("payload", {}), "contrato de proposta incompleto")
    require(all(key in final_allocations[0] for key in ("projectId", "resourceType", "resourceId", "startDate", "endDate", "memberIds")), "contrato de alocação incompleto")
    require(all(key in final_transports[0] for key in ("origin", "destination", "durationDays", "arrivalDate", "status")) if final_transports else True, "contrato de transporte incompleto")
    report["contracts"] = {"allocations": True, "transports": True, "proposals": True, "availability": True}

    report["metrics"] = {
        "employees": 40, "teams": 8, "initialProjects": 12, "finalProjects": 13,
        "plannedAllocations": len(final_allocations),
        "confirmedTransports": sum(1 for t in final_transports if t.get("status") == "CONFIRMED"),
        "pendingTransports": sum(1 for t in final_transports if t.get("status") == "PENDING"),
        "proposalCalls": api.calls["planning"], "teamCalls": api.calls["team"], "projectCalls": api.calls["project"],
        "generationMsInitial": generation_ms,
        "projectsWithProposalItemsInitial": len({item.get("projectId") for item in items(proposal) if item.get("projectId")}),
        "unattendedInitial": len(proposal.get("payload", {}).get("unattendedProjects", [])),
        "fixedSnapshotMembers": len(fixed_members),
    }
    print(json.dumps({"status": "PASS", "report": report}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except AcceptanceFailure as error:
        print(json.dumps({"status": "FAIL", "error": str(error)}, ensure_ascii=False, indent=2), file=sys.stderr)
        sys.exit(1)
