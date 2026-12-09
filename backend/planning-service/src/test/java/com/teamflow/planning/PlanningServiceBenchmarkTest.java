package com.teamflow.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.teamflow.planning.api.ProposalResponse;
import com.teamflow.planning.client.*;
import com.teamflow.planning.repository.PlanningRepository;
import com.teamflow.planning.service.PlanningService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Technical benchmark only; it is not the stage-4 acceptance scenario. */
class PlanningServiceBenchmarkTest {
    private static final UUID ORGANIZATION = UUID.fromString("11111111-1111-1111-1111-111111111111");

    @Test
    void measuresGenerationForSyntheticVolumes() {
        for (int size : List.of(10, 20, 40)) {
            Fixture fixture = fixture(size);
            for (int i = 0; i < 2; i++) fixture.service().generateProposal(ORGANIZATION);
            clearInvocations(fixture.projects(), fixture.teams());

            List<Long> samples = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                long start = System.nanoTime();
                fixture.service().generateProposal(ORGANIZATION);
                samples.add((System.nanoTime() - start) / 1_000_000);
            }
            long average = Math.round(samples.stream().mapToLong(Long::longValue).average().orElse(0));
            long projectCalls = mockingDetails(fixture.projects()).getInvocations().stream().count();
            long teamCalls = mockingDetails(fixture.teams()).getInvocations().stream().count();
            System.out.printf("BENCHMARK size=%d samplesMs=%s averageMs=%d projectClientCalls=%d teamClientCalls=%d%n",
                    size, samples, average, projectCalls, teamCalls);
        }
    }

    private Fixture fixture(int size) {
        PlanningRepository repository = mock(PlanningRepository.class);
        ProjectClient projects = mock(ProjectClient.class);
        TeamClient teams = mock(TeamClient.class);
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        List<RemoteProject> projectsData = new ArrayList<>();
        List<RemoteTeam> teamsData = new ArrayList<>();
        List<RemoteEmployee> employeesData = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            UUID teamId = UUID.nameUUIDFromBytes(("team-" + size + "-" + i).getBytes());
            UUID employeeId = UUID.nameUUIDFromBytes(("employee-" + size + "-" + i).getBytes());
            UUID projectId = UUID.nameUUIDFromBytes(("project-" + size + "-" + i).getBytes());
            teamsData.add(new RemoteTeam(teamId, ORGANIZATION, "Team " + i, 1, "ACTIVE", "City"));
            employeesData.add(new RemoteEmployee(employeeId, ORGANIZATION, "Employee " + i, "role", true, "City"));
            projectsData.add(new RemoteProject(projectId, ORGANIZATION, "Project " + i,
                    LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 5), 5, List.of(), "NORMAL", true, null));
            when(teams.employeesForTeam(ORGANIZATION, teamId)).thenReturn(List.of(new RemoteMembership(teamId, employeeId, "role")));
            when(teams.getTeam(ORGANIZATION, teamId)).thenReturn(teamsData.get(i));
            when(teams.getEmployee(ORGANIZATION, employeeId)).thenReturn(employeesData.get(i));
            when(teams.unavailability(ORGANIZATION, employeeId)).thenReturn(List.of());
            when(teams.teamsForEmployee(ORGANIZATION, employeeId)).thenReturn(List.of(new RemoteMembership(teamId, employeeId, "role")));
        }
        when(projects.list(ORGANIZATION)).thenReturn(projectsData);
        when(projects.get(eq(ORGANIZATION), any())).thenAnswer(invocation -> projectsData.stream().filter(p -> p.id().equals(invocation.getArgument(1))).findFirst().orElseThrow());
        when(teams.listTeams(ORGANIZATION)).thenReturn(teamsData);
        when(teams.listEmployees(ORGANIZATION)).thenReturn(employeesData);
        when(repository.allocations(any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(repository.transports(any())).thenReturn(List.of());
        when(repository.exceptions(any(), any())).thenReturn(List.of());
        when(repository.allocationMemberIds(any(), any())).thenReturn(java.util.Set.of());
        when(repository.currentRevision(any())).thenReturn(0L);
        when(repository.nextProposalVersion(any())).thenReturn(1L);
        when(repository.saveProposal(any(), anyLong(), anyLong(), anyString(), any())).thenAnswer(invocation ->
                new ProposalResponse(UUID.randomUUID(), ORGANIZATION, 1, "DRAFT", invocation.getArgument(3),
                        OffsetDateTime.now(), OffsetDateTime.now(), 0, invocation.getArgument(4)));
        return new Fixture(new PlanningService(repository, mapper, projects, teams), projects, teams);
    }

    private record Fixture(PlanningService service, ProjectClient projects, TeamClient teams) {}
}
