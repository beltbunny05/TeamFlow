package com.teamflow.planning.api;
import java.time.LocalDate; import java.util.UUID;
public record TimelineTransport(UUID id, String resourceType, UUID resourceId, String origin, String destination, LocalDate startDate, Integer durationDays, LocalDate arrivalDate, String status, boolean pending, String source, long revision, UUID originProjectId, UUID destinationProjectId) {
    public TimelineTransport(UUID id, String resourceType, UUID resourceId, String origin, String destination,
                             LocalDate startDate, Integer durationDays, LocalDate arrivalDate, String status,
                             boolean pending, String source) {
        this(id, resourceType, resourceId, origin, destination, startDate, durationDays, arrivalDate, status,
                pending, source, 0, null, null);
    }
}
