package com.teamflow.project.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.project.api.ProjectPageResponse;
import com.teamflow.project.api.ProjectRequest;
import com.teamflow.project.api.ProjectResponse;
import com.teamflow.project.domain.Project;
import com.teamflow.project.exception.ProjectNotFoundException;
import com.teamflow.project.repository.ProjectRepository;
import com.teamflow.project.repository.ProjectOperationRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Service
public class ProjectService {
    private final ProjectRepository repository;
    private final ProjectOperationRepository operations;
    private final ObjectMapper mapper;

    @Autowired
    public ProjectService(ProjectRepository repository, ProjectOperationRepository operations, ObjectMapper mapper) {
        this.repository = repository; this.operations = operations; this.mapper = mapper;
    }

    public ProjectService(ProjectRepository repository) {
        this(repository, null, new ObjectMapper());
    }

    @Transactional
    public ProjectResponse createIdempotent(UUID organizationId, ProjectRequest request, String key, String fingerprint) {
        ProjectOperationRepository.Operation operation = operations.createOrGet(organizationId, key, fingerprint, "CREATE_PROJECT", UUID.randomUUID());
        if (!fingerprint.equals(operation.fingerprint())) throw new IllegalArgumentException("Idempotency-Key was already used with a different request");
        if ("COMPLETED".equals(operation.status())) return mapper.convertValue(operation.result(), ProjectResponse.class);
        operations.processing(organizationId, operation.id());
        ProjectResponse result = create(organizationId, request);
        operations.complete(organizationId, operation.id(), mapper.valueToTree(result));
        return result;
    }

    @Transactional
    public ProjectResponse updateIdempotent(UUID organizationId, UUID id, ProjectRequest request, long expectedRevision, String key, String fingerprint) {
        ProjectOperationRepository.Operation operation = operations.createOrGet(organizationId, key, fingerprint, "UPDATE_PROJECT", UUID.randomUUID());
        if (!fingerprint.equals(operation.fingerprint())) throw new IllegalArgumentException("Idempotency-Key was already used with a different request");
        if ("COMPLETED".equals(operation.status())) return mapper.convertValue(operation.result(), ProjectResponse.class);
        operations.processing(organizationId, operation.id());
        Project current = repository.findById(organizationId, id).orElseThrow(() -> new ProjectNotFoundException(id));
        if (current.revision() != expectedRevision) throw new org.springframework.dao.OptimisticLockingFailureException("Project revision is stale");
        Project updated = fromRequest(current.id(), current.organizationId(), request, current.revision(), current.deletedAt(), current.createdAt(), now());
        ProjectResponse result = repository.update(updated).map(this::toResponse).orElseThrow(() -> new org.springframework.dao.OptimisticLockingFailureException("Project revision is stale"));
        operations.complete(organizationId, operation.id(), mapper.valueToTree(result));
        return result;
    }

    public String fingerprint(String operation, UUID id, Object request, long expectedRevision) {
        try {
            String value = operation + "|" + (id == null ? "" : id) + "|" + expectedRevision + "|" + mapper.writeValueAsString(request);
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder result = new StringBuilder(); for (byte b : digest) result.append(String.format("%02x", b)); return result.toString();
        } catch (Exception exception) { throw new IllegalStateException("Could not fingerprint project operation", exception); }
    }

    @Transactional
    public ProjectResponse deleteIdempotent(UUID organizationId, UUID id, long expectedRevision, String key, String fingerprint) {
        ProjectOperationRepository.Operation operation = operations.createOrGet(organizationId, key, fingerprint, "DELETE_PROJECT", UUID.randomUUID());
        if (!fingerprint.equals(operation.fingerprint())) throw new IllegalArgumentException("Idempotency-Key was already used with a different request");
        if ("COMPLETED".equals(operation.status())) return mapper.convertValue(operation.result(), ProjectResponse.class);
        operations.processing(organizationId, operation.id());
        ProjectResponse result = repository.logicalDelete(organizationId, id, expectedRevision).map(this::toResponse).orElseThrow(() -> new org.springframework.dao.OptimisticLockingFailureException("Project revision is stale or project is already deleted"));
        operations.complete(organizationId, operation.id(), mapper.valueToTree(result)); return result;
    }

    @Transactional
    public ProjectResponse restoreIdempotent(UUID organizationId, UUID id, long expectedRevision, String key, String fingerprint) {
        ProjectOperationRepository.Operation operation = operations.createOrGet(organizationId, key, fingerprint, "RESTORE_PROJECT", UUID.randomUUID());
        if (!fingerprint.equals(operation.fingerprint())) throw new IllegalArgumentException("Idempotency-Key was already used with a different request");
        if ("COMPLETED".equals(operation.status())) return mapper.convertValue(operation.result(), ProjectResponse.class);
        operations.processing(organizationId, operation.id());
        ProjectResponse result = repository.restore(organizationId, id, expectedRevision).map(this::toResponse).orElseThrow(() -> new org.springframework.dao.OptimisticLockingFailureException("Project revision is stale or project is not deleted"));
        operations.complete(organizationId, operation.id(), mapper.valueToTree(result)); return result;
    }

    public ProjectResponse create(UUID organizationId, ProjectRequest request) {
        OffsetDateTime now = now();
        Project project = fromRequest(UUID.randomUUID(), organizationId, normalizeCreateRequest(request), 0, null, now, now);
        return toResponse(repository.save(project));
    }

    private ProjectRequest normalizeCreateRequest(ProjectRequest request) {
        LocalDate start = request.plannedStartDate();
        LocalDate end = request.plannedEndDate();
        if (start == null && end == null) {
            start = LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1);
            end = start.plusDays(4);
        } else if (start == null) start = end.minusDays(4);
        else if (end == null) end = start.plusDays(4);
        if (end.isBefore(start)) throw new IllegalArgumentException("Project period is invalid");
        return new ProjectRequest(request.identification(), request.client(), request.description(), start, end,
                request.estimatedDurationDays(), request.competencies(), request.qualifications(), request.localities(),
                request.services(), request.priority(), request.continuousExecution(), request.desiredPeople());
    }

    public ProjectPageResponse list(UUID organizationId, int page, int size) {
        long total = repository.count(organizationId);
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new ProjectPageResponse(repository.findAll(organizationId, page, size).stream()
                .map(this::toResponse).toList(), page, size, total, totalPages);
    }

    public ProjectResponse findById(UUID organizationId, UUID id) {
        return repository.findById(organizationId, id).map(this::toResponse)
                .orElseThrow(() -> new ProjectNotFoundException(id));
    }

    public ProjectResponse update(UUID organizationId, UUID id, ProjectRequest request) {
        Project current = repository.findById(organizationId, id)
                .orElseThrow(() -> new ProjectNotFoundException(id));
        Project updated = fromRequest(current.id(), current.organizationId(), request,
                current.revision(), current.deletedAt(), current.createdAt(), now());
        return repository.update(updated).map(this::toResponse)
                .orElseThrow(() -> new ProjectNotFoundException(id));
    }

    private Project fromRequest(UUID id, UUID organizationId, ProjectRequest request,
                                long revision, OffsetDateTime deletedAt, OffsetDateTime createdAt, OffsetDateTime updatedAt) {
        return new Project(id, organizationId, request.identification().trim(), normalized(request.client()),
                normalized(request.description()), request.plannedStartDate(), request.plannedEndDate(),
                request.estimatedDurationDays(), request.competencies(), request.qualifications(),
                request.localities(), request.services(), request.priority() == null ? "NORMAL" : request.priority().toUpperCase(), request.continuousExecution() == null || request.continuousExecution(), request.desiredPeople(), revision, deletedAt, createdAt, updatedAt);
    }

    private ProjectResponse toResponse(Project project) {
        return new ProjectResponse(project.id(), project.organizationId(), project.identification(),
                project.client(), project.description(), project.plannedStartDate(), project.plannedEndDate(),
                project.estimatedDurationDays(), project.competencies(), project.qualifications(),
                project.localities(), project.services(), project.priority(), project.continuousExecution(), project.desiredPeople(), project.revision(), project.deletedAt(), project.createdAt(), project.updatedAt());
    }

    private String normalized(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private OffsetDateTime now() {
        return OffsetDateTime.now(ZoneOffset.UTC);
    }
}
