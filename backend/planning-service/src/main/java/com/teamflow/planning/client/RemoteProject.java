package com.teamflow.planning.client;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record RemoteProject(UUID id, UUID organizationId, String identification,
                            String client, String description,
                            LocalDate plannedStartDate, LocalDate plannedEndDate,
                            Integer estimatedDurationDays, List<RemoteLocality> localities,
                            List<String> competencies, List<String> qualifications,
                            List<Object> services,
                            String priority, boolean continuousExecution, Integer desiredPeople,
                            long revision, java.time.OffsetDateTime deletedAt) {
    public RemoteProject(UUID id, UUID organizationId, String identification,
                         LocalDate plannedStartDate, LocalDate plannedEndDate,
                         Integer estimatedDurationDays, List<RemoteLocality> localities,
                         String priority, boolean continuousExecution, Integer desiredPeople) {
        this(id, organizationId, identification, null, null, plannedStartDate, plannedEndDate, estimatedDurationDays,
                localities, null, null, null, priority, continuousExecution, desiredPeople, 0, null);
    }
}
