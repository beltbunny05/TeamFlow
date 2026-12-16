package com.teamflow.planning.api;
import java.time.LocalDate;
import java.util.List; import java.util.UUID;
public record TimelineProject(UUID id, String identification, List<String> localities,
                              LocalDate plannedStartDate, LocalDate plannedEndDate, long revision,
                              List<UUID> allocationIds, List<UUID> proposalAllocationIds) {}
