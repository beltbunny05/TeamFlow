package com.teamflow.planning.repository;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.planning.api.PlanningOperationResponse;
import com.teamflow.planning.exception.IdempotencyKeyConflictException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

@Repository
public class PlanningOperationRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public PlanningOperationRepository(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public PlanningOperationResponse createOrGet(UUID organizationId, String actorId, String operationType,
                                                   String idempotencyKey, String requestFingerprint,
                                                   UUID correlationId, UUID operationId) {
        OffsetDateTime now = now();
        jdbc.update("""
                INSERT INTO planning_operations
                    (id, organization_id, actor_id, operation_type, idempotency_key,
                     request_fingerprint, correlation_id, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?)
                ON CONFLICT (organization_id, idempotency_key) DO NOTHING
                """, operationId, organizationId, actorId, operationType, idempotencyKey,
                requestFingerprint, correlationId, now, now);
        PlanningOperationResponse operation = findForUpdate(organizationId, idempotencyKey).orElseThrow();
        if (!requestFingerprint.equals(requestFingerprint(organizationId, operation.id()).orElseThrow())) {
            throw new IdempotencyKeyConflictException("Idempotency-Key was already used with a different request");
        }
        return operation;
    }

    public PlanningOperationResponse markProcessing(UUID organizationId, UUID operationId) {
        if (jdbc.update("UPDATE planning_operations SET status='PROCESSING', updated_at=? WHERE organization_id=? AND id=? AND status IN ('RECEIVED','RETRYABLE_FAILURE')",
                now(), organizationId, operationId) == 0) throw new IllegalStateException("Operation cannot transition to PROCESSING");
        return find(organizationId, operationId).orElseThrow();
    }

    public PlanningOperationResponse complete(UUID organizationId, UUID operationId, int resultStatus, JsonNode result) {
        if (jdbc.update("UPDATE planning_operations SET status='COMPLETED', result_status=?, result_body=?::jsonb, error_code=NULL, error_message=NULL, updated_at=? WHERE organization_id=? AND id=? AND status='PROCESSING'",
                resultStatus, result.toString(), now(), organizationId, operationId) == 0) throw new IllegalStateException("Operation cannot transition to COMPLETED");
        return find(organizationId, operationId).orElseThrow();
    }

    public PlanningOperationResponse fail(UUID organizationId, UUID operationId, String status, String errorCode, String errorMessage) {
        if (!"RETRYABLE_FAILURE".equals(status) && !"FAILED".equals(status)) {
            throw new IllegalArgumentException("Invalid operation failure status");
        }
        if (jdbc.update("UPDATE planning_operations SET status=?, error_code=?, error_message=?, updated_at=? WHERE organization_id=? AND id=? AND status='PROCESSING'",
                status, errorCode, truncate(errorMessage), now(), organizationId, operationId) == 0) throw new IllegalStateException("Operation cannot transition to failure");
        return find(organizationId, operationId).orElseThrow();
    }

    public Optional<PlanningOperationResponse> find(UUID organizationId, UUID operationId) {
        return jdbc.query("SELECT * FROM planning_operations WHERE organization_id=? AND id=?",
                this::row, organizationId, operationId).stream().findFirst();
    }

    public Optional<PlanningOperationResponse> findForUpdate(UUID organizationId, String idempotencyKey) {
        return jdbc.query("SELECT * FROM planning_operations WHERE organization_id=? AND idempotency_key=? FOR UPDATE",
                this::row, organizationId, idempotencyKey).stream().findFirst();
    }

    public Optional<PlanningOperationResponse> findByKey(UUID organizationId, String idempotencyKey) {
        return jdbc.query("SELECT * FROM planning_operations WHERE organization_id=? AND idempotency_key=?",
                this::row, organizationId, idempotencyKey).stream().findFirst();
    }

    public Optional<String> requestFingerprint(UUID organizationId, UUID operationId) {
        return jdbc.query("SELECT request_fingerprint FROM planning_operations WHERE organization_id=? AND id=?",
                (rs, ignored) -> rs.getString(1), organizationId, operationId).stream().findFirst();
    }

    public void recordFailure(UUID organizationId, UUID operationId, String actorId, String operationType,
                              String idempotencyKey, String requestFingerprint, UUID correlationId,
                              String status, String errorCode, String errorMessage) {
        OffsetDateTime now = now();
        jdbc.update("""
                INSERT INTO planning_operations
                    (id, organization_id, actor_id, operation_type, idempotency_key,
                     request_fingerprint, correlation_id, status, error_code, error_message, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (organization_id, idempotency_key) DO UPDATE SET
                    status=CASE WHEN planning_operations.status='PROCESSING' THEN EXCLUDED.status ELSE planning_operations.status END,
                    error_code=CASE WHEN planning_operations.status='PROCESSING' THEN EXCLUDED.error_code ELSE planning_operations.error_code END,
                    error_message=CASE WHEN planning_operations.status='PROCESSING' THEN EXCLUDED.error_message ELSE planning_operations.error_message END,
                    updated_at=CASE WHEN planning_operations.status='PROCESSING' THEN EXCLUDED.updated_at ELSE planning_operations.updated_at END
                """, operationId, organizationId, actorId, operationType, idempotencyKey,
                requestFingerprint, correlationId, status, errorCode, truncate(errorMessage), now, now);
    }

    private PlanningOperationResponse row(ResultSet rs, int ignored) throws java.sql.SQLException {
        String result = rs.getString("result_body");
        JsonNode resultBody;
        try {
            resultBody = result == null ? null : mapper.readTree(result);
        } catch (java.io.IOException exception) {
            throw new java.sql.SQLException("Invalid operation result JSON", exception);
        }
        return new PlanningOperationResponse(
                rs.getObject("id", UUID.class),
                rs.getObject("organization_id", UUID.class),
                rs.getString("operation_type"),
                rs.getString("status"),
                rs.getObject("correlation_id", UUID.class),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("updated_at", OffsetDateTime.class),
                (Integer) rs.getObject("result_status"), resultBody,
                rs.getString("error_code"), rs.getString("error_message"));
    }

    private String truncate(String message) {
        if (message == null) return null;
        return message.length() <= 500 ? message : message.substring(0, 500);
    }

    private OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }
}
