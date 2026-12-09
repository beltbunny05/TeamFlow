package com.teamflow.planning.api;

import com.teamflow.planning.client.RemoteUnavailability;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record TimelineResponse(UUID organizationId, LocalDate from, LocalDate to, String source,
                               TimelineProposal proposal, List<TimelineProject> projects,
                               List<TimelineTeam> teams, List<TimelineEmployee> employees,
                               List<TimelineAllocation> allocations, List<TimelineAllocation> proposalAllocations,
                               List<TimelineTransport> transports, List<TimelineTransport> proposalTransports,
                               List<TimelineIssue> issues) {
}

