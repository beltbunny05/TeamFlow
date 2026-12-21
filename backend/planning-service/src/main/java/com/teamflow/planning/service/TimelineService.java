package com.teamflow.planning.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.planning.api.*;
import com.teamflow.planning.client.*;
import com.teamflow.planning.repository.PlanningRepository;
import com.teamflow.planning.repository.OperationalDiagnosticRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class TimelineService {
    private final PlanningRepository repository;
    private final ObjectMapper mapper;
    private final ProjectClient projects;
    private final TeamClient teams;
    private final OperationalDiagnosticRepository diagnostics;

    public TimelineService(PlanningRepository repository, ObjectMapper mapper,
                           ProjectClient projects, TeamClient teams) {
        this(repository, mapper, projects, teams, null);
    }

    @Autowired
    public TimelineService(PlanningRepository repository, ObjectMapper mapper,
                           ProjectClient projects, TeamClient teams, OperationalDiagnosticRepository diagnostics) {
        this.repository = repository;
        this.mapper = mapper;
        this.projects = projects;
        this.teams = teams;
        this.diagnostics = diagnostics;
    }

    public TimelineResponse read(UUID organizationId, LocalDate from, LocalDate to, UUID proposalId) {
        validateRange(from, to);
        List<AllocationResponse> confirmed = repository.allocations(organizationId, null, null, null, from, to)
                .stream().filter(a -> !"CANCELLED".equals(a.status()))
                .filter(a -> intersects(a.startDate(), a.endDate(), from, to)).toList();
        List<TransportResponse> confirmedTransports = repository.transports(organizationId).stream()
                .filter(t -> !"CANCELLED".equals(t.status()) && transportIntersects(t, from, to)).toList();

        ProposalResponse proposal = proposalId == null ? null : repository.proposal(organizationId, proposalId)
                .orElseThrow(() -> new NoSuchElementException("Proposal not found"));
        List<ProposalItem> proposalItems = proposal == null ? List.of() : readItems(proposal.payload());
        List<ProposalItem> proposalAllocations = proposalItems.stream()
                .filter(item -> Set.of("CREATE", "UPDATE", "RETAIN").contains(item.operation()))
                .filter(item -> item.startDate() != null && item.endDate() != null && intersects(item.startDate(), item.endDate(), from, to))
                .toList();
        List<ProposalItem> proposalTransports = proposalItems.stream()
                .filter(item -> "TRANSPORT".equals(item.operation()))
                .filter(item -> item.startDate() != null && (item.durationDays() == null
                        ? !item.startDate().isAfter(to)
                        : intersects(item.startDate(), item.arrivalDate(), from, to))).toList();

        Set<UUID> projectIds = new LinkedHashSet<>();
        confirmed.forEach(a -> projectIds.add(a.projectId()));
        proposalAllocations.stream().map(ProposalItem::projectId).filter(Objects::nonNull).forEach(projectIds::add);
        proposalTransports.stream().map(ProposalItem::projectId).filter(Objects::nonNull).forEach(projectIds::add);
        List<RemoteProject> remoteProjects = projects.list(organizationId).stream()
                .filter(p -> projectIds.contains(p.id()) || projectRangeIntersects(p, from, to)).toList();

        Set<UUID> teamIds = new LinkedHashSet<>();
        Set<UUID> employeeIds = new LinkedHashSet<>();
        confirmed.forEach(a -> addResource(a.resourceType(), a.resourceId(), a.memberIds(), teamIds, employeeIds));
        proposalAllocations.forEach(item -> addResource(item.resourceType(), item.resourceId(), List.of(), teamIds, employeeIds));
        proposalTransports.forEach(item -> addResource(item.resourceType(), item.resourceId(), List.of(), teamIds, employeeIds));
        confirmed.stream().filter(a -> "TEAM".equals(a.resourceType())).forEach(a -> employeeIds.addAll(a.memberIds()));

        Map<UUID, RemoteTeam> remoteTeams = teams.listTeams(organizationId).stream()
                .collect(Collectors.toMap(RemoteTeam::id, Function.identity()));
        Map<UUID, RemoteEmployee> remoteEmployees = teams.listEmployees(organizationId).stream()
                .filter(employee -> employeeIds.contains(employee.id())).collect(Collectors.toMap(RemoteEmployee::id, Function.identity()));

        Map<UUID, List<RemoteMembership>> membershipsByTeam = new LinkedHashMap<>();
        for (UUID teamId : teamIds) {
            List<RemoteMembership> memberships = teams.employeesForTeam(organizationId, teamId);
            membershipsByTeam.put(teamId, memberships);
            memberships.stream().map(RemoteMembership::employeeId).forEach(employeeIds::add);
        }
        for (UUID employeeId : employeeIds) remoteEmployees.putIfAbsent(employeeId, teams.getEmployee(organizationId, employeeId));
        Map<UUID, List<RemoteMembership>> membershipsByEmployee = new LinkedHashMap<>();
        for (UUID employeeId : employeeIds) {
            List<RemoteMembership> memberships = teams.teamsForEmployee(organizationId, employeeId);
            membershipsByEmployee.put(employeeId, memberships);
            memberships.stream().map(RemoteMembership::teamId).forEach(teamIds::add);
        }
        Map<UUID, List<RemoteUnavailability>> unavailable = new LinkedHashMap<>();
        for (UUID employeeId : employeeIds) {
            unavailable.put(employeeId, teams.unavailability(organizationId, employeeId).stream()
                    .filter(u -> intersects(u.startDate(), u.endDate(), from, to)).toList());
        }

        List<TimelineAllocation> allocationView = confirmed.stream().map(a -> allocation(a, "CONFIRMED", "RETAIN")).toList();
        List<TimelineAllocation> proposalAllocationView = proposalAllocations.stream().map(item -> proposalAllocation(item, membershipsByTeam)).toList();
        List<TimelineTransport> transportView = confirmedTransports.stream().map(t -> transport(t, "CONFIRMED")).toList();
        List<TimelineTransport> proposalTransportView = proposalTransports.stream().map(this::proposalTransport).toList();
        List<TimelineIssue> issues = new ArrayList<>(proposalItems.stream().filter(this::isIssue).map(this::issue).toList());
        if (diagnostics != null) {
            Set<UUID> visibleAllocations = confirmed.stream().map(AllocationResponse::id).collect(Collectors.toSet());
            diagnostics.activeForOrganization(organizationId).stream().filter(d -> visibleAllocations.contains(d.allocationId()))
                    .filter(d -> d.startDate() == null || intersects(d.startDate(), d.endDate(), from, to))
                    .map(d -> new TimelineIssue(d.id(), "PLANNING_PENDING".equals(d.severity()) ? "PENDING" : "ALERT", d.code(), d.description(), d.projectId(), d.resourceId(), d.relatedCommitmentIds(), "DIRECT"))
                    .forEach(issues::add);
        }

        return new TimelineResponse(organizationId, from, to, proposal == null ? "CONFIRMED" : "PROPOSAL",
                proposal == null ? null : new TimelineProposal(proposal.id(), proposal.version(), proposal.status(), proposal.baseRevision()),
                remoteProjects.stream().map(p -> project(p, confirmed, proposalAllocationView)).toList(),
                remoteTeams.values().stream().filter(t -> teamIds.contains(t.id())).map(t -> team(t, membershipsByTeam.getOrDefault(t.id(), List.of()), confirmed, proposalAllocationView)).toList(),
                remoteEmployees.values().stream().map(e -> employee(e, membershipsByEmployee.getOrDefault(e.id(), List.of()), confirmed, proposalAllocationView, unavailable.getOrDefault(e.id(), List.of()))).toList(),
                allocationView, proposalAllocationView, transportView, proposalTransportView, issues);
    }

    private TimelineProject project(RemoteProject p, List<AllocationResponse> allocations, List<TimelineAllocation> proposal) {
        return new TimelineProject(p.id(), p.identification(), p.localities() == null ? List.of() : p.localities().stream().map(RemoteLocality::identification).toList(),
                p.plannedStartDate(), p.plannedEndDate(), p.revision(),
                allocations.stream().filter(a -> p.id().equals(a.projectId())).map(AllocationResponse::id).toList(),
                proposal.stream().filter(a -> p.id().equals(a.projectId())).map(TimelineAllocation::id).toList());
    }

    private TimelineTeam team(RemoteTeam team, List<RemoteMembership> memberships, List<AllocationResponse> allocations, List<TimelineAllocation> proposal) {
        return new TimelineTeam(team.id(), team.identification(), memberships.stream().map(RemoteMembership::employeeId).distinct().sorted(Comparator.comparing(UUID::toString)).toList(),
                allocations.stream().filter(a -> "TEAM".equals(a.resourceType()) && team.id().equals(a.resourceId())).map(AllocationResponse::id).toList(),
                proposal.stream().filter(a -> "TEAM".equals(a.resourceType()) && team.id().equals(a.resourceId())).map(TimelineAllocation::id).toList());
    }

    private TimelineEmployee employee(RemoteEmployee employee, List<RemoteMembership> memberships, List<AllocationResponse> allocations,
                                      List<TimelineAllocation> proposal, List<RemoteUnavailability> unavailable) {
        return new TimelineEmployee(employee.id(), employee.identification(), employee.primaryRole(), employee.initialLocation(),
                memberships.stream().map(RemoteMembership::teamId).distinct().sorted(Comparator.comparing(UUID::toString)).toList(),
                allocations.stream().filter(a -> a.memberIds().contains(employee.id())).map(AllocationResponse::id).toList(),
                proposal.stream().filter(a -> a.memberIds().contains(employee.id()) || ("EMPLOYEE".equals(a.resourceType()) && employee.id().equals(a.resourceId()))).map(TimelineAllocation::id).toList(), unavailable);
    }

    private TimelineAllocation allocation(AllocationResponse a, String source, String operation) {
        return new TimelineAllocation(a.id(), a.projectId(), a.resourceType(), a.resourceId(), a.startDate(), a.endDate(), a.fixed(), a.status(), a.memberIds(), a.revision(), a.periodMode(), source, operation);
    }

    private TimelineAllocation proposalAllocation(ProposalItem item, Map<UUID, List<RemoteMembership>> membershipsByTeam) {
        List<UUID> members = "TEAM".equals(item.resourceType())
                ? membershipsByTeam.getOrDefault(item.resourceId(), List.of()).stream().map(RemoteMembership::employeeId).distinct().toList()
                : item.resourceId() == null ? List.of() : List.of(item.resourceId());
        return new TimelineAllocation(item.itemId(), item.projectId(), item.resourceType(), item.resourceId(), item.startDate(), item.endDate(), item.fixed(), item.status(),
                members, 0, null, "PROPOSAL", item.operation());
    }

    private TimelineTransport transport(TransportResponse t, String source) {
        return new TimelineTransport(t.id(), t.resourceType(), t.resourceId(), t.origin(), t.destination(), t.startDate(), t.durationDays(), t.arrivalDate(), t.status(), t.durationDays() == null, source, t.revision(), t.originProjectId(), t.destinationProjectId());
    }

    private TimelineTransport proposalTransport(ProposalItem item) {
        return new TimelineTransport(item.itemId(), item.resourceType(), item.resourceId(), item.origin(), item.destination(), item.startDate(), item.durationDays(), item.arrivalDate(), item.status(), item.durationDays() == null, "PROPOSAL");
    }

    private TimelineIssue issue(ProposalItem item) {
        String severity = item.status().startsWith("ALERT") || "BLOCKING".equals(item.status()) ? "ALERT" : "PENDING";
        return new TimelineIssue(item.itemId(), severity, item.operation(), item.explanation(), item.projectId(), item.resourceId(), item.conflictIds(), "PROPOSAL");
    }

    private boolean isIssue(ProposalItem item) { return item.status() != null && (item.status().startsWith("ALERT") || item.status().startsWith("PENDING") || "BLOCKING".equals(item.status())); }
    private List<ProposalItem> readItems(JsonNode payload) { if (payload == null || !payload.path("items").isArray()) return List.of(); return mapper.convertValue(payload.path("items"), mapper.getTypeFactory().constructCollectionType(List.class, ProposalItem.class)); }
    private void addResource(String type, UUID id, List<UUID> members, Set<UUID> teamIds, Set<UUID> employeeIds) { if (id == null) return; if ("TEAM".equals(type)) { teamIds.add(id); employeeIds.addAll(members); } else if ("EMPLOYEE".equals(type)) employeeIds.add(id); }
    private boolean projectRangeIntersects(RemoteProject p, LocalDate from, LocalDate to) { return p.plannedStartDate() != null && p.plannedEndDate() != null && intersects(p.plannedStartDate(), p.plannedEndDate(), from, to); }
    private LocalDate transportEnd(TransportResponse t) { return t.arrivalDate() == null ? t.startDate() : t.arrivalDate(); }
    private boolean transportIntersects(TransportResponse t, LocalDate from, LocalDate to) {
        return t.durationDays() == null ? !t.startDate().isAfter(to) : intersects(t.startDate(), transportEnd(t), from, to);
    }
    private boolean intersects(LocalDate start, LocalDate end, LocalDate from, LocalDate to) { return start != null && end != null && !end.isBefore(from) && !to.isBefore(start); }
    private void validateRange(LocalDate from, LocalDate to) { if (from == null || to == null || to.isBefore(from)) throw new IllegalArgumentException("to must be on or after from"); }
}
