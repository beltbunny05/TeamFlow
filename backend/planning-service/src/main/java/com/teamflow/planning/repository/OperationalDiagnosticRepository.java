package com.teamflow.planning.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.planning.api.ConflictResponse;
import com.teamflow.planning.api.OperationalDiagnosticResponse;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;

@Repository
public class OperationalDiagnosticRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public OperationalDiagnosticRepository(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public void replaceActive(UUID organizationId, UUID allocationId, UUID projectId, long planningRevision, List<ConflictResponse> diagnostics) {
        jdbc.update("DELETE FROM allocation_diagnostics WHERE organization_id=? AND allocation_id=? AND state='ACTIVE'", organizationId, allocationId);
        for (ConflictResponse diagnostic : diagnostics) {
            String key = logicalKey(diagnostic);
            jdbc.update("""
                    INSERT INTO allocation_diagnostics
                    (id, organization_id, allocation_id, logical_key, code, category, severity,
                     resource_type, resource_id, project_id, related_commitment_ids, start_date,
                     end_date, description, state, planning_revision, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?, 'ACTIVE', ?, ?, ?)
                    ON CONFLICT (organization_id, allocation_id, logical_key, state)
                    DO UPDATE SET severity=EXCLUDED.severity, related_commitment_ids=EXCLUDED.related_commitment_ids,
                                  start_date=EXCLUDED.start_date, end_date=EXCLUDED.end_date,
                                  description=EXCLUDED.description, planning_revision=EXCLUDED.planning_revision,
                                  updated_at=EXCLUDED.updated_at
                    """, UUID.randomUUID(), organizationId, allocationId, key, diagnostic.type(),
                    category(diagnostic), diagnostic.severity(), diagnostic.resourceType(), diagnostic.resourceId(),
                    projectId, json(diagnostic.commitmentIds()), diagnostic.startDate(), diagnostic.endDate(),
                    diagnostic.description(), planningRevision, now(), now());
        }
    }

    public List<OperationalDiagnosticResponse> active(UUID organizationId, UUID allocationId) {
        return jdbc.query("SELECT * FROM allocation_diagnostics WHERE organization_id=? AND allocation_id=? AND state='ACTIVE' ORDER BY start_date, id", this::row, organizationId, allocationId);
    }

    public List<OperationalDiagnosticResponse> activeForOrganization(UUID organizationId) {
        return jdbc.query("SELECT * FROM allocation_diagnostics WHERE organization_id=? AND state='ACTIVE' ORDER BY start_date, id", this::row, organizationId);
    }

    public void clear(UUID organizationId, UUID allocationId) {
        jdbc.update("DELETE FROM allocation_diagnostics WHERE organization_id=? AND allocation_id=?", organizationId, allocationId);
    }

    public void replaceIncomplete(UUID organizationId, UUID allocationId, UUID projectId, long planningRevision, String description) {
        jdbc.update("DELETE FROM allocation_diagnostics WHERE organization_id=? AND allocation_id=? AND state='ACTIVE'", organizationId, allocationId);
        String key = "OPERATIONAL_EVALUATION_INCOMPLETE|" + allocationId;
        jdbc.update("""
                INSERT INTO allocation_diagnostics
                (id, organization_id, allocation_id, logical_key, code, category, severity,
                 project_id, related_commitment_ids, start_date, end_date, description, state,
                 planning_revision, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'PENDING', 'PLANNING_PENDING', ?, '[]'::jsonb, NULL, NULL, ?, 'ACTIVE', ?, ?, ?)
                ON CONFLICT (organization_id, allocation_id, logical_key, state)
                DO UPDATE SET description=EXCLUDED.description, planning_revision=EXCLUDED.planning_revision,
                              updated_at=EXCLUDED.updated_at
        """, UUID.randomUUID(), organizationId, allocationId, key, "OPERATIONAL_EVALUATION_INCOMPLETE", projectId,
                description, planningRevision, now(), now());
    }

    private String category(ConflictResponse diagnostic) {
        return "PLANNING_PENDING".equals(diagnostic.severity()) || diagnostic.type().contains("PENDING") ? "PENDING" : "CONFLICT";
    }

    private String logicalKey(ConflictResponse diagnostic) {
        return String.join("|", Objects.toString(diagnostic.type(), ""), Objects.toString(diagnostic.resourceType(), ""),
                Objects.toString(diagnostic.resourceId(), ""), Objects.toString(diagnostic.startDate(), ""),
                Objects.toString(diagnostic.endDate(), ""), diagnostic.commitmentIds() == null ? "" : diagnostic.commitmentIds().stream().map(UUID::toString).sorted().reduce("", (a,b) -> a + "," + b));
    }

    private String json(List<UUID> values) {
        try { return mapper.writeValueAsString(values == null ? List.of() : values); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("Could not serialize diagnostic references", exception); }
    }

    private OperationalDiagnosticResponse row(ResultSet rs, int ignored) throws java.sql.SQLException {
        try {
            JsonNode ids = mapper.readTree(rs.getString("related_commitment_ids"));
            List<UUID> commitments = new ArrayList<>(); ids.forEach(id -> commitments.add(UUID.fromString(id.asText())));
            return new OperationalDiagnosticResponse(rs.getObject("id", UUID.class), rs.getObject("organization_id", UUID.class),
                    rs.getObject("allocation_id", UUID.class), rs.getString("code"), rs.getString("category"),
                    rs.getString("severity"), rs.getString("resource_type"), rs.getObject("resource_id", UUID.class),
                    rs.getObject("project_id", UUID.class), commitments, rs.getObject("start_date", java.time.LocalDate.class),
                    rs.getObject("end_date", java.time.LocalDate.class), rs.getString("description"), rs.getString("state"),
                    rs.getLong("planning_revision"), rs.getObject("updated_at", OffsetDateTime.class));
        } catch (JsonProcessingException exception) { throw new java.sql.SQLException("Invalid diagnostic references", exception); }
    }

    private OffsetDateTime now() { return OffsetDateTime.now(ZoneOffset.UTC); }
}
