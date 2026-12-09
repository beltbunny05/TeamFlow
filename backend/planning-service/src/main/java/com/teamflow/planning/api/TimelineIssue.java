package com.teamflow.planning.api;
import java.util.List; import java.util.UUID;
public record TimelineIssue(UUID id, String severity, String type, String message, UUID projectId, UUID resourceId, List<UUID> relatedIds, String source) {}
