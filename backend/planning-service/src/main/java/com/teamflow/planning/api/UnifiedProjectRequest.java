package com.teamflow.planning.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record UnifiedProjectRequest(@NotBlank String identification, String client, String description,
                                    @NotNull LocalDate plannedStartDate, @NotNull LocalDate plannedEndDate,
                                    Integer estimatedDurationDays, @Valid List<UnifiedProjectLocality> localities,
                                    String priority, Boolean continuousExecution, Integer desiredPeople,
                                    @Valid List<UnifiedParticipation> participations) {
    public record UnifiedProjectLocality(@NotBlank String identification) {}
    public record UnifiedParticipation(@NotNull String resourceType, @NotNull UUID resourceId,
                                       @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                                       String periodMode) {}
}
