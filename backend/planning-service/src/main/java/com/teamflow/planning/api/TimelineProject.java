package com.teamflow.planning.api;
import java.util.List; import java.util.UUID;
public record TimelineProject(UUID id, String identification, List<String> localities, List<UUID> allocationIds, List<UUID> proposalAllocationIds) {}
