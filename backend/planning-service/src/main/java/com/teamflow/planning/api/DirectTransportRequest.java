package com.teamflow.planning.api;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;

public record DirectTransportRequest(@NotNull String resourceType, @NotNull UUID resourceId,
                                     @NotNull String origin, @NotNull String destination,
                                     @NotNull LocalDate startDate, Integer durationDays, UUID originProjectId, UUID destinationProjectId) {
    public DirectTransportRequest(String resourceType, UUID resourceId, String origin, String destination,
                                  LocalDate startDate, Integer durationDays) {
        this(resourceType, resourceId, origin, destination, startDate, durationDays, null, null);
    }
}
