package com.teamflow.planning.api;
import com.teamflow.planning.client.RemoteUnavailability; import java.util.List; import java.util.UUID;
public record TimelineEmployee(UUID id, String identification, String primaryRole, String initialLocation, List<UUID> teamIds, List<UUID> allocationIds, List<UUID> proposalAllocationIds, List<RemoteUnavailability> unavailability) {}
