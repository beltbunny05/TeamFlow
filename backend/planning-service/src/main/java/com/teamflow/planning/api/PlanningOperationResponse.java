package com.teamflow.planning.api;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.OffsetDateTime;
import java.util.UUID;

public record PlanningOperationResponse(
        UUID id,
        UUID organizationId,
        String operationType,
        String status,
        UUID correlationId,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        Integer resultStatus,
        JsonNode result,
        String errorCode,
        String errorMessage,
        String currentStep,
        Integer attemptCount,
        OffsetDateTime nextAttemptAt,
        String leaseOwner,
        UUID projectId,
        Long projectRevision) {
}
