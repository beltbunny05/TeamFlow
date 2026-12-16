package com.teamflow.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.planning.api.*;
import com.teamflow.planning.client.*;
import com.teamflow.planning.repository.PlanningRepository;
import com.teamflow.planning.service.TimelineService;
import org.junit.jupiter.api.Test;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TimelineServiceTest {
    private final UUID organization = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();
    private final UUID teamId = UUID.randomUUID();
    private final UUID employeeId = UUID.randomUUID();
    private final PlanningRepository repository = mock(PlanningRepository.class);
    private final ProjectClient projects = mock(ProjectClient.class);
    private final TeamClient teams = mock(TeamClient.class);
    private final TimelineService service = new TimelineService(repository, new ObjectMapper().findAndRegisterModules(), projects, teams);

    @Test
    void rejectsInvalidAndExcludesAllocationsOutsideInclusiveRange() {
        assertThatThrownBy(() -> service.read(organization, LocalDate.of(2027, 3, 2), LocalDate.of(2027, 3, 1), null))
                .isInstanceOf(IllegalArgumentException.class);
        when(repository.allocations(any(), any(), any(), any(), eq(LocalDate.of(2027, 3, 1)), eq(LocalDate.of(2027, 3, 31))))
                .thenReturn(List.of(allocation(LocalDate.of(2027, 2, 28), LocalDate.of(2027, 3, 1)), allocation(LocalDate.of(2027, 4, 1), LocalDate.of(2027, 4, 2))));
        prepareRemoteData();
        TimelineResponse response = service.read(organization, LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 31), null);
        assertThat(response.allocations()).extracting(TimelineAllocation::id).containsExactly(allocationId(0));
        assertThat(response.allocations()).singleElement().extracting(TimelineAllocation::periodMode).isEqualTo("CUSTOM");
        assertThat(response.projects()).singleElement().satisfies(project -> {
            assertThat(project.plannedStartDate()).isEqualTo(LocalDate.of(2027, 3, 1));
            assertThat(project.plannedEndDate()).isEqualTo(LocalDate.of(2027, 3, 31));
        });
    }

    @Test
    void keepsConfirmedAndExplicitProposalDataSeparateAndSharesTheSameResourceReferences() {
        UUID allocationId = UUID.randomUUID();
        AllocationResponse confirmed = new AllocationResponse(allocationId, organization, projectId, "TEAM", teamId,
                LocalDate.of(2027, 3, 5), LocalDate.of(2027, 3, 5), true, "CONFIRMED", now(), now(), 2, List.of(employeeId));
        UUID proposalId = UUID.randomUUID();
        ProposalItem item = new ProposalItem(UUID.randomUUID(), "CREATE", projectId, "Project", "TEAM", teamId, "Team",
                LocalDate.of(2027, 3, 7), LocalDate.of(2027, 3, 8), false, "VIABLE", "candidate", List.of());
        ObjectMapper proposalMapper = new ObjectMapper().findAndRegisterModules();
        var payload = proposalMapper.createObjectNode().set("items", proposalMapper.valueToTree(List.of(item)));
        when(repository.allocations(any(), any(), any(), any(), any(), any())).thenReturn(List.of(confirmed));
        when(repository.proposal(organization, proposalId)).thenReturn(Optional.of(new ProposalResponse(proposalId, organization, 4, "DRAFT", "candidate", now(), now(), 2, payload)));
        prepareRemoteData();
        TimelineResponse response = service.read(organization, LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 31), proposalId);
        assertThat(response.source()).isEqualTo("PROPOSAL");
        assertThat(response.allocations()).extracting(TimelineAllocation::id).containsExactly(allocationId);
        assertThat(response.proposalAllocations()).hasSize(1);
        assertThat(response.teams()).singleElement().satisfies(team -> {
            assertThat(team.allocationIds()).containsExactly(allocationId);
            assertThat(team.proposalAllocationIds()).containsExactly(item.itemId());
        });
        assertThat(response.employees()).singleElement().satisfies(employee -> {
            assertThat(employee.allocationIds()).containsExactly(allocationId);
            assertThat(employee.proposalAllocationIds()).containsExactly(item.itemId());
        });
    }

    @Test
    void preservesPendingTransportWithoutInventingDuration() {
        when(repository.allocations(any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(repository.transports(organization)).thenReturn(List.of(new TransportResponse(UUID.randomUUID(), organization, "EMPLOYEE", employeeId,
                "A", "B", LocalDate.of(2027, 3, 10), null, null, "PENDING", now(), now(), 0)));
        prepareRemoteData();
        TimelineTransport transport = service.read(organization, LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 31), null).transports().get(0);
        assertThat(transport.pending()).isTrue();
        assertThat(transport.durationDays()).isNull();
        assertThat(transport.arrivalDate()).isNull();
    }

    private void prepareRemoteData() {
        when(projects.list(organization)).thenReturn(List.of(new RemoteProject(projectId, organization, "Project", LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 31), 1, List.of(new RemoteLocality("Campinas")), "NORMAL", true, null)));
        when(teams.listTeams(organization)).thenReturn(List.of(new RemoteTeam(teamId, organization, "Team", 1, "ACTIVE", "Franca")));
        when(teams.listEmployees(organization)).thenReturn(List.of(new RemoteEmployee(employeeId, organization, "Employee", "Role", true, "Franca")));
        when(teams.employeesForTeam(organization, teamId)).thenReturn(List.of(new RemoteMembership(teamId, employeeId, "Role")));
        when(teams.teamsForEmployee(organization, employeeId)).thenReturn(List.of(new RemoteMembership(teamId, employeeId, "Role")));
        when(teams.unavailability(organization, employeeId)).thenReturn(List.of());
    }

    private AllocationResponse allocation(LocalDate start, LocalDate end) {
        return new AllocationResponse(allocationId(0), organization, projectId, "TEAM", teamId, start, end, false, "CONFIRMED", now(), now(), 0, List.of(employeeId));
    }
    private UUID allocationId(int ignored) { return UUID.fromString("00000000-0000-0000-0000-000000000001"); }
    private OffsetDateTime now() { return OffsetDateTime.parse("2027-01-01T00:00:00Z"); }
}
