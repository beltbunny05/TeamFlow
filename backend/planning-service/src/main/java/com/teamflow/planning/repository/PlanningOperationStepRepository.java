package com.teamflow.planning.repository;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

@Repository
public class PlanningOperationStepRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    public PlanningOperationStepRepository(JdbcTemplate jdbc, ObjectMapper mapper) { this.jdbc = jdbc; this.mapper = mapper; }
    public void ensure(UUID org, UUID operationId, String key, String type) {
        OffsetDateTime now = now();
        jdbc.update("INSERT INTO planning_operation_steps (id,organization_id,operation_id,step_key,step_type,status,created_at,updated_at) VALUES (?,?,?,?,?,'RECEIVED',?,?) ON CONFLICT (organization_id,operation_id,step_key) DO NOTHING", UUID.randomUUID(), org, operationId, key, type, now, now);
    }
    public Optional<Step> find(UUID org, UUID operationId, String key) {
        return jdbc.query("SELECT * FROM planning_operation_steps WHERE organization_id=? AND operation_id=? AND step_key=?", (rs, i) -> new Step(rs.getString("status"), read(rs.getString("result_body")), rs.getInt("attempt_count")), org, operationId, key).stream().findFirst();
    }
    public boolean processing(UUID org, UUID operationId, String key, String owner, OffsetDateTime until) {
        return jdbc.update("UPDATE planning_operation_steps SET status='PROCESSING',attempt_count=attempt_count+1,lease_owner=?,lease_until=?,updated_at=? WHERE organization_id=? AND operation_id=? AND step_key=? AND status IN ('RECEIVED','WAITING_RETRY')", owner, until, now(), org, operationId, key) == 1;
    }
    public void resetExpired(UUID org, UUID operationId, String key) {
        jdbc.update("UPDATE planning_operation_steps SET status='RECEIVED',lease_owner=NULL,lease_until=NULL,updated_at=? WHERE organization_id=? AND operation_id=? AND step_key=? AND status='PROCESSING' AND lease_until < ?", now(), org, operationId, key, now());
    }
    public void complete(UUID org, UUID operationId, String key, JsonNode result) {
        jdbc.update("UPDATE planning_operation_steps SET status='COMPLETED',result_body=?::jsonb,lease_owner=NULL,lease_until=NULL,error_code=NULL,error_message=NULL,updated_at=? WHERE organization_id=? AND operation_id=? AND step_key=? AND status='PROCESSING'", result == null ? null : result.toString(), now(), org, operationId, key);
    }
    public void retry(UUID org, UUID operationId, String key, OffsetDateTime next, String code, String message) {
        jdbc.update("UPDATE planning_operation_steps SET status='WAITING_RETRY',next_attempt_at=?,error_code=?,error_message=?,lease_owner=NULL,lease_until=NULL,updated_at=? WHERE organization_id=? AND operation_id=? AND step_key=?", next, code, message == null ? null : message.substring(0, Math.min(500, message.length())), now(), org, operationId, key);
    }
    private JsonNode read(String value) { try { return value == null ? null : mapper.readTree(value); } catch (Exception e) { throw new IllegalStateException("Invalid saga step result", e); } }
    private OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }
    public record Step(String status, JsonNode result, int attempts) {}
}
