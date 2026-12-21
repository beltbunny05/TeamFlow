package com.teamflow.planning.api;
import java.time.LocalDate; import java.time.OffsetDateTime; import java.util.UUID;
public record TransportResponse(UUID id, UUID organizationId, String resourceType, UUID resourceId,
                                String origin, String destination, LocalDate startDate, Integer durationDays,
                                LocalDate arrivalDate, String status, OffsetDateTime createdAt,
                                OffsetDateTime updatedAt, long revision, UUID originProjectId, UUID destinationProjectId) {
    public TransportResponse(UUID id, UUID organizationId, String resourceType, UUID resourceId,
                             String origin, String destination, LocalDate startDate, Integer durationDays,
                             LocalDate arrivalDate, String status, OffsetDateTime createdAt,
                             OffsetDateTime updatedAt) {
        this(id, organizationId, resourceType, resourceId, origin, destination, startDate, durationDays,
                arrivalDate, status, createdAt, updatedAt, 0, null, null);
    }
    public TransportResponse(UUID id, UUID organizationId, String resourceType, UUID resourceId,
                             String origin, String destination, LocalDate startDate, Integer durationDays,
                             LocalDate arrivalDate, String status, OffsetDateTime createdAt,
                             OffsetDateTime updatedAt, long revision) {
        this(id, organizationId, resourceType, resourceId, origin, destination, startDate, durationDays,
                arrivalDate, status, createdAt, updatedAt, revision, null, null);
    }
}
