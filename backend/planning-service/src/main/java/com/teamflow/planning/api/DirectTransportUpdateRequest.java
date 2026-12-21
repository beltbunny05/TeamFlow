package com.teamflow.planning.api;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.UUID;

public record DirectTransportUpdateRequest(@NotNull String resourceType, @NotNull UUID resourceId,
                                           @NotNull String origin, @NotNull String destination,
                                           @NotNull LocalDate startDate, Integer durationDays,
                                           @NotNull Long expectedRevision, UUID originProjectId, UUID destinationProjectId) {
    public DirectTransportUpdateRequest(String resourceType, UUID resourceId, String origin, String destination,
                                        LocalDate startDate, Integer durationDays, Long expectedRevision) {
        this(resourceType, resourceId, origin, destination, startDate, durationDays, expectedRevision, null, null);
    }
}
