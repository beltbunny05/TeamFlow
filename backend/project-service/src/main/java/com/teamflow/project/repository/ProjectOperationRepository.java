package com.teamflow.project.repository;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

@Repository
public class ProjectOperationRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public ProjectOperationRepository(JdbcTemplate jdbc, ObjectMapper mapper) { this.jdbc = jdbc; this.mapper = mapper; }

    public Operation createOrGet(UUID org, String key, String fingerprint, String type, UUID id) {
        OffsetDateTime now = now();
        jdbc.update("""
                INSERT INTO project_operations (id, organization_id, idempotency_key, request_fingerprint,
                    operation_type, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'RECEIVED', ?, ?)
                ON CONFLICT (organization_id, idempotency_key) DO NOTHING
                """, id, org, key, fingerprint, type, now, now);
        return findForUpdate(org, key).orElseThrow();
    }

    public Optional<Operation> findForUpdate(UUID org, String key) {
        return jdbc.query("SELECT * FROM project_operations WHERE organization_id=? AND idempotency_key=? FOR UPDATE", this::row, org, key).stream().findFirst();
    }

    public void processing(UUID org, UUID id) {
        if (jdbc.update("UPDATE project_operations SET status='PROCESSING', updated_at=? WHERE organization_id=? AND id=? AND status='RECEIVED'", now(), org, id) == 0) throw new IllegalStateException("Project operation is not processable");
    }

    public void complete(UUID org, UUID id, JsonNode result) {
        jdbc.update("UPDATE project_operations SET status='COMPLETED', result_body=?::jsonb, updated_at=? WHERE organization_id=? AND id=? AND status='PROCESSING'", result.toString(), now(), org, id);
    }

    private Operation row(java.sql.ResultSet rs, int ignored) throws java.sql.SQLException {
        String result = rs.getString("result_body");
        try { return new Operation(rs.getObject("id", UUID.class), rs.getString("request_fingerprint"), rs.getString("status"), result == null ? null : mapper.readTree(result)); }
        catch (java.io.IOException e) { throw new java.sql.SQLException("Invalid project operation result", e); }
    }
    private OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }
    public record Operation(UUID id, String fingerprint, String status, JsonNode result) {}
}
