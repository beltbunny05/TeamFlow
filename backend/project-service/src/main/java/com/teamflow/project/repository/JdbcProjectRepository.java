package com.teamflow.project.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.project.domain.Project;
import com.teamflow.project.domain.ProjectLocation;
import com.teamflow.project.domain.ProjectServiceItem;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JdbcProjectRepository implements ProjectRepository {
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final RowMapper<Project> rowMapper = this::mapRow;

    public JdbcProjectRepository(JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    public Project save(Project project) {
        jdbcTemplate.update("""
                INSERT INTO projects (id, organization_id, identification, client, description,
                    planned_start_date, planned_end_date, estimated_duration_days, competencies,
                    qualifications, localities, services, priority, continuous_execution, desired_people, revision, deleted_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, CAST(? AS jsonb), CAST(? AS jsonb),
                    CAST(? AS jsonb), CAST(? AS jsonb), ?, ?, ?, ?, ?, ?, ?)
                """,
                project.id(), project.organizationId(), project.identification(), project.client(),
                project.description(), project.plannedStartDate(), project.plannedEndDate(),
                project.estimatedDurationDays(), json(project.competencies()), json(project.qualifications()),
                json(project.localities()), json(project.services()), project.priority(), project.continuousExecution(), project.desiredPeople(), project.revision(), project.deletedAt(), project.createdAt(), project.updatedAt());
        return project;
    }

    @Override
    public List<Project> findAll(UUID organizationId, int page, int size) {
        return jdbcTemplate.query("""
                SELECT id, organization_id, identification, client, description, planned_start_date,
                    planned_end_date, estimated_duration_days, competencies, qualifications,
                    localities, services, priority, continuous_execution, desired_people, revision, deleted_at, created_at, updated_at
                FROM projects WHERE organization_id = ?
                AND deleted_at IS NULL ORDER BY identification, id LIMIT ? OFFSET ?
                """, rowMapper, organizationId, size, page * size);
    }

    @Override
    public long count(UUID organizationId) {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM projects WHERE organization_id = ? AND deleted_at IS NULL", Long.class, organizationId);
        return count == null ? 0 : count;
    }

    @Override
    public Optional<Project> findById(UUID organizationId, UUID id) {
        return jdbcTemplate.query("""
                SELECT id, organization_id, identification, client, description, planned_start_date,
                    planned_end_date, estimated_duration_days, competencies, qualifications,
                    localities, services, priority, continuous_execution, desired_people, revision, deleted_at, created_at, updated_at
                FROM projects WHERE organization_id = ? AND id = ? AND deleted_at IS NULL
                """, rowMapper, organizationId, id).stream().findFirst();
    }

    @Override
    public Optional<Project> update(Project project) {
        int updated = jdbcTemplate.update("""
                UPDATE projects SET identification = ?, client = ?, description = ?,
                    planned_start_date = ?, planned_end_date = ?, estimated_duration_days = ?,
                    competencies = CAST(? AS jsonb), qualifications = CAST(? AS jsonb),
                    localities = CAST(? AS jsonb), services = CAST(? AS jsonb), priority = ?, continuous_execution = ?, desired_people = ?, revision = revision + 1, updated_at = ?
                WHERE organization_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL
                """,
                project.identification(), project.client(), project.description(), project.plannedStartDate(),
                project.plannedEndDate(), project.estimatedDurationDays(), json(project.competencies()),
                json(project.qualifications()), json(project.localities()), json(project.services()), project.priority(), project.continuousExecution(), project.desiredPeople(),
                project.updatedAt(), project.organizationId(), project.id(), project.revision());
        return updated == 0 ? Optional.empty() : findById(project.organizationId(), project.id());
    }

    @Override
    public Optional<Project> logicalDelete(UUID organizationId, UUID id, long expectedRevision) {
        int changed = jdbcTemplate.update("UPDATE projects SET deleted_at=COALESCE(deleted_at, ?), revision=revision+1, updated_at=? WHERE organization_id=? AND id=? AND revision=? AND deleted_at IS NULL", OffsetDateTime.now(), OffsetDateTime.now(), organizationId, id, expectedRevision);
        return changed == 0 ? Optional.empty() : findIncludingDeleted(organizationId, id);
    }

    @Override
    public Optional<Project> restore(UUID organizationId, UUID id, long expectedRevision) {
        int changed = jdbcTemplate.update("UPDATE projects SET deleted_at=NULL, revision=revision+1, updated_at=? WHERE organization_id=? AND id=? AND revision=? AND deleted_at IS NOT NULL", OffsetDateTime.now(), organizationId, id, expectedRevision);
        return changed == 0 ? Optional.empty() : findById(organizationId, id);
    }

    private Optional<Project> findIncludingDeleted(UUID organizationId, UUID id) {
        return jdbcTemplate.query("SELECT id, organization_id, identification, client, description, planned_start_date, planned_end_date, estimated_duration_days, competencies, qualifications, localities, services, priority, continuous_execution, desired_people, revision, deleted_at, created_at, updated_at FROM projects WHERE organization_id=? AND id=?", rowMapper, organizationId, id).stream().findFirst();
    }

    private Project mapRow(ResultSet resultSet, int rowNum) throws SQLException {
        return new Project(
                resultSet.getObject("id", UUID.class),
                resultSet.getObject("organization_id", UUID.class),
                resultSet.getString("identification"),
                resultSet.getString("client"),
                resultSet.getString("description"),
                resultSet.getObject("planned_start_date", java.time.LocalDate.class),
                resultSet.getObject("planned_end_date", java.time.LocalDate.class),
                (Integer) resultSet.getObject("estimated_duration_days"),
                readList(resultSet.getString("competencies"), objectMapper.getTypeFactory()
                        .constructCollectionType(List.class, String.class)),
                readList(resultSet.getString("qualifications"), objectMapper.getTypeFactory()
                        .constructCollectionType(List.class, String.class)),
                readList(resultSet.getString("localities"), objectMapper.getTypeFactory()
                        .constructCollectionType(List.class, ProjectLocation.class)),
                readList(resultSet.getString("services"), objectMapper.getTypeFactory()
                        .constructCollectionType(List.class, ProjectServiceItem.class)),
                resultSet.getString("priority"), resultSet.getBoolean("continuous_execution"),
                (Integer) resultSet.getObject("desired_people"), resultSet.getLong("revision"), resultSet.getObject("deleted_at", OffsetDateTime.class),
                resultSet.getObject("created_at", OffsetDateTime.class),
                resultSet.getObject("updated_at", OffsetDateTime.class));
    }

    private <T> List<T> readList(String value, com.fasterxml.jackson.databind.JavaType type) {
        if (value == null) return null;
        try {
            return objectMapper.readValue(value, type);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Stored project JSON is invalid", exception);
        }
    }

    private String json(Object value) {
        if (value == null) return null;
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Project data cannot be serialized", exception);
        }
    }
}
