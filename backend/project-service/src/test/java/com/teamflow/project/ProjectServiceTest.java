package com.teamflow.project;

import com.teamflow.project.api.ProjectRequest;
import com.teamflow.project.domain.Project;
import com.teamflow.project.repository.ProjectRepository;
import com.teamflow.project.service.ProjectService;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProjectServiceTest {
    private final ProjectRepository repository = mock(ProjectRepository.class);
    private final ProjectService service = new ProjectService(repository);

    @Test
    void createsProjectWithExplicitStartAndCompletesTheFiveDayPeriod() {
        UUID organizationId = UUID.randomUUID();
        ProjectRequest request = new ProjectRequest("Projeto Norte", null, null,
                LocalDate.of(2026, 12, 1), null, 5, null, null, null, null);
        when(repository.save(any(Project.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.create(organizationId, request);

        assertThat(response.identification()).isEqualTo("Projeto Norte");
        assertThat(response.plannedStartDate()).isEqualTo(request.plannedStartDate());
        assertThat(response.plannedEndDate()).isEqualTo(request.plannedStartDate().plusDays(4));
        assertThat(response.estimatedDurationDays()).isEqualTo(5);
        verify(repository).save(any(Project.class));
    }

    @Test
    void createsProjectWithOnlyIdentificationAndPersistsAnInclusiveFiveDayPeriod() {
        UUID organizationId = UUID.randomUUID();
        ProjectRequest request = new ProjectRequest("Somente nome", null, null,
                null, null, null, null, null, null, null);
        when(repository.save(any(Project.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.create(organizationId, request);

        assertThat(response.plannedStartDate()).isNotNull();
        assertThat(response.plannedStartDate().getDayOfMonth()).isEqualTo(1);
        assertThat(response.plannedEndDate()).isEqualTo(response.plannedStartDate().plusDays(4));
        assertThat(response.localities()).isNull();
    }

    @Test
    void completesPeriodWhenOnlyEndDateIsProvided() {
        UUID organizationId = UUID.randomUUID();
        LocalDate end = LocalDate.of(2027, 3, 10);
        ProjectRequest request = new ProjectRequest("Projeto com término", null, null,
                null, end, null, null, null, null, null);
        when(repository.save(any(Project.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.create(organizationId, request);

        assertThat(response.plannedStartDate()).isEqualTo(end.minusDays(4));
        assertThat(response.plannedEndDate()).isEqualTo(end);
    }
}
