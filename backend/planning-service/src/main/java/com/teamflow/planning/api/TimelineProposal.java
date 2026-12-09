package com.teamflow.planning.api;
import java.util.UUID;
public record TimelineProposal(UUID id, long version, String status, long baseRevision) {}
