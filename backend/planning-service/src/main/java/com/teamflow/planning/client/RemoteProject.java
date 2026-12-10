package com.teamflow.planning.client;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record RemoteProject(UUID id, UUID organizationId, String identification,
                            LocalDate plannedStartDate, LocalDate plannedEndDate,
                            Integer estimatedDurationDays, List<RemoteLocality> localities,
                            String priority, boolean continuousExecution, Integer desiredPeople,
                            long revision, java.time.OffsetDateTime deletedAt) {
    public RemoteProject(UUID id, UUID organizationId, String identification,
                         LocalDate plannedStartDate, LocalDate plannedEndDate,
                         Integer estimatedDurationDays, List<RemoteLocality> localities,
                         String priority, boolean continuousExecution, Integer desiredPeople) {
        this(id, organizationId, identification, plannedStartDate, plannedEndDate, estimatedDurationDays,
                localities, priority, continuousExecution, desiredPeople, 0, null);
    }
}
