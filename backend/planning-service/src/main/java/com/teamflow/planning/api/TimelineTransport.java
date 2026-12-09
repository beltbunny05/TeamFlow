package com.teamflow.planning.api;
import java.time.LocalDate; import java.util.UUID;
public record TimelineTransport(UUID id, String resourceType, UUID resourceId, String origin, String destination, LocalDate startDate, Integer durationDays, LocalDate arrivalDate, String status, boolean pending, String source) {}
