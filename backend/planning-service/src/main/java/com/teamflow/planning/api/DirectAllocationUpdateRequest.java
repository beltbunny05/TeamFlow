package com.teamflow.planning.api;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;

public record DirectAllocationUpdateRequest(@NotNull UUID projectId, @NotNull String resourceType,
                                            @NotNull UUID resourceId, @NotNull LocalDate startDate,
                                            @NotNull LocalDate endDate, String periodMode,
                                            @NotNull Long expectedRevision) {
    public String normalizedPeriodMode() {
        return periodMode == null || periodMode.isBlank() ? "CUSTOM" : periodMode.trim().toUpperCase();
    }
}
