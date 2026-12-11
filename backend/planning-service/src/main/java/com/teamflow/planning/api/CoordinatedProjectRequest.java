package com.teamflow.planning.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;

/** A single, explicit command for coordinated project changes. */
public record CoordinatedProjectRequest(
        @NotBlank String mode,
        @NotNull Long expectedProjectRevision,
        String identification,
        String client,
        String description,
        LocalDate plannedStartDate,
        LocalDate plannedEndDate,
        Integer estimatedDurationDays,
        @Valid List<UnifiedProjectLocality> localities,
        String priority,
        Boolean continuousExecution,
        Integer desiredPeople,
        @Valid List<UnifiedParticipation> participations) {

    public record UnifiedProjectLocality(@NotBlank String identification) {}

    public record UnifiedParticipation(
            @NotNull String resourceType,
            @NotNull java.util.UUID resourceId,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            String periodMode) {}
}
