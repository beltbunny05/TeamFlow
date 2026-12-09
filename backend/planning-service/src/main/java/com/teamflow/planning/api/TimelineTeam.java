package com.teamflow.planning.api;
import java.util.List; import java.util.UUID;
public record TimelineTeam(UUID id, String identification, List<UUID> employeeIds, List<UUID> allocationIds, List<UUID> proposalAllocationIds) {}
