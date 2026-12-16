package com.teamflow.planning.api;
import java.time.LocalDate; import java.util.List; import java.util.UUID;
public record TimelineAllocation(UUID id, UUID projectId, String resourceType, UUID resourceId, LocalDate startDate, LocalDate endDate, boolean fixed, String status, List<UUID> memberIds, long revision, String periodMode, String source, String operation) {}
