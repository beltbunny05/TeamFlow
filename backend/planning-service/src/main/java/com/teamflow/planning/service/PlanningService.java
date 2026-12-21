package com.teamflow.planning.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.teamflow.planning.api.*;
import com.teamflow.planning.client.*;
import com.teamflow.planning.exception.IdempotencyKeyConflictException;
import com.teamflow.planning.exception.OperationFailedException;
import com.teamflow.planning.exception.OperationInProgressException;
import com.teamflow.planning.repository.PlanningRepository;
import com.teamflow.planning.repository.PlanningOperationRepository;
import com.teamflow.planning.repository.OperationalDiagnosticRepository;
import com.teamflow.planning.repository.PlanningOperationStepRepository;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.DataAccessException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.scheduling.annotation.Scheduled;

import java.time.LocalDate;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class PlanningService {
    private final PlanningRepository repo;
    private final ObjectMapper mapper;
    private final ProjectClient projects;
    private final TeamClient teams;
    private final PlanningOperationRepository operations;
    private final OperationalDiagnosticRepository diagnostics;
    private final PlanningOperationStepRepository sagaSteps;
    private final TransactionTemplate transactionTemplate;
    private final String operationActor;
    private final Duration sagaLeaseDuration;
    private final SagaRetryPolicy sagaRetryPolicy;
    private final String sagaOwnerId;

    public PlanningService(PlanningRepository repo, ObjectMapper mapper) {
        this(repo, mapper, null, null, null, null, null, null, "development-system", 30, 5, 1000, 120000, 0.2);
    }

    public PlanningService(PlanningRepository repo, ObjectMapper mapper, ProjectClient projects, TeamClient teams) {
        this(repo, mapper, projects, teams, null, null, null, null, "development-system", 30, 5, 1000, 120000, 0.2);
    }

    @Autowired
    public PlanningService(PlanningRepository repo, ObjectMapper mapper, ProjectClient projects, TeamClient teams,
                           PlanningOperationRepository operations, OperationalDiagnosticRepository diagnostics,
                           PlanningOperationStepRepository sagaSteps,
                           PlatformTransactionManager transactionManager,
                           @Value("${teamflow.operation.actor:development-system}") String operationActor,
                           @Value("${teamflow.saga.lease-seconds:30}") long leaseSeconds,
                           @Value("${teamflow.saga.max-attempts:5}") int maxAttempts,
                           @Value("${teamflow.saga.initial-delay-ms:1000}") long initialDelayMs,
                           @Value("${teamflow.saga.max-delay-ms:120000}") long maxDelayMs,
                           @Value("${teamflow.saga.jitter:0.2}") double jitter) {
        this.repo = repo;
        this.mapper = mapper;
        this.projects = projects;
        this.teams = teams;
        this.operations = operations;
        this.diagnostics = diagnostics;
        this.sagaSteps = sagaSteps;
        this.transactionTemplate = transactionManager == null ? null : new TransactionTemplate(transactionManager);
        this.operationActor = operationActor;
        this.sagaLeaseDuration = Duration.ofSeconds(Math.max(1, leaseSeconds));
        this.sagaRetryPolicy = new SagaRetryPolicy(Math.max(1, maxAttempts), Duration.ofMillis(Math.max(1, initialDelayMs)), Duration.ofMillis(Math.max(1, maxDelayMs)), jitter);
        this.sagaOwnerId = operationActor + "@" + UUID.randomUUID();
    }

    public DirectAllocationResponse createDirect(UUID org, DirectAllocationRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        DirectAllocationRequest normalized = normalizeDirect(request);
        return executeOperation(org, "CREATE_DIRECT_ALLOCATION", idempotencyKey, correlationId, normalized, DirectAllocationResponse.class, () -> {
            repo.lockOrganization(org);
            validateReferences(org, new AllocationRequest(normalized.projectId(), normalized.resourceType(), normalized.resourceId(), normalized.startDate(), normalized.endDate(), false));
            AllocationResponse allocation = repo.saveAllocation(org, new AllocationRequest(normalized.projectId(), normalized.resourceType(), normalized.resourceId(), normalized.startDate(), normalized.endDate(), false), snapshotMembers(org, new AllocationRequest(normalized.projectId(), normalized.resourceType(), normalized.resourceId(), normalized.startDate(), normalized.endDate(), false)), normalized.normalizedPeriodMode());
            DirectAllocationResponse result = refreshDiagnostics(org, allocation);
            refreshRelatedDiagnostics(org, result.diagnostics());
            return result;
        });
    }

    public UnifiedProjectResponse createUnified(UUID org, UnifiedProjectRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        UnifiedProjectRequest normalized = normalizeCreateRequest(request);
        PlanningOperationResponse operation = startUnified(org, normalized, idempotencyKey, correlationId);
        if ("COMPLETED".equals(operation.status())) return mapper.convertValue(operation.result(), UnifiedProjectResponse.class);
        throw new OperationInProgressException("Unified project creation is " + operation.status());
    }

    public PlanningOperationResponse startUnified(UUID org, UnifiedProjectRequest request, String idempotencyKey, UUID correlationId) {
        request = normalizeCreateRequest(request);
        String key = idempotencyKey.trim();
        JsonNode payload = mapper.valueToTree(request);
        ObjectNode envelope = mapper.createObjectNode().put("operationType", "CREATE_UNIFIED_PROJECT"); envelope.set("payload", payload);
        String fingerprint = fingerprint(envelope);
        UUID correlation = correlationId == null ? UUID.randomUUID() : correlationId;
        UUID operationId = UUID.randomUUID();
        PlanningOperationResponse operation = transactionTemplate.execute(tx -> operations.createOrGet(org, operationActor, "CREATE_UNIFIED_PROJECT", key, fingerprint, correlation, operationId, payload));
        if ("COMPLETED".equals(operation.status()) || "COMPENSATED".equals(operation.status())) return operation;
        runUnified(org, operation.id());
        return operations.find(org, operation.id()).orElseThrow();
    }

    private UnifiedProjectRequest normalizeCreateRequest(UnifiedProjectRequest request) {
        if (request == null) throw new IllegalArgumentException("Project data is required");
        LocalDate start = request.plannedStartDate();
        LocalDate end = request.plannedEndDate();
        if (start == null && end == null) {
            start = LocalDate.now(java.time.ZoneOffset.UTC).withDayOfMonth(1);
            end = start.plusDays(4);
        } else if (start == null) {
            start = end.minusDays(4);
        } else if (end == null) {
            end = start.plusDays(4);
        }
        if (end.isBefore(start)) throw new IllegalArgumentException("Project period is invalid");
        return new UnifiedProjectRequest(request.identification(), request.client(), request.description(), start, end,
                request.estimatedDurationDays(), request.localities(), request.priority(), request.continuousExecution(),
                request.desiredPeople(), request.participations());
    }

    public PlanningOperationResponse startCoordinatedUpdate(UUID org, UUID projectId, long expectedRevision,
                                                            CoordinatedProjectRequest request, String idempotencyKey,
                                                            UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        if (projectId == null || expectedRevision < 0) throw new IllegalArgumentException("Project and revision are required");
        String mode = request.mode().trim().toUpperCase();
        if (!Set.of("UPDATE", "MOVE", "RESIZE").contains(mode)) throw new IllegalArgumentException("mode must be UPDATE, MOVE or RESIZE");
        ObjectNode payload = mapper.valueToTree(request);
        payload.put("projectId", projectId.toString());
        payload.put("expectedProjectRevision", expectedRevision);
        return startCoordinated(org, "UPDATE_UNIFIED_PROJECT", idempotencyKey, correlationId, payload);
    }

    public PlanningOperationResponse startCoordinatedDelete(UUID org, UUID projectId, long expectedRevision,
                                                            String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        ObjectNode payload = mapper.createObjectNode().put("projectId", projectId.toString()).put("expectedProjectRevision", expectedRevision);
        return startCoordinated(org, "DELETE_UNIFIED_PROJECT", idempotencyKey, correlationId, payload);
    }

    public PlanningOperationResponse startCoordinatedRestore(UUID org, UUID projectId, long expectedRevision,
                                                             String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        ObjectNode payload = mapper.createObjectNode().put("projectId", projectId.toString()).put("expectedProjectRevision", expectedRevision);
        return startCoordinated(org, "RESTORE_UNIFIED_PROJECT", idempotencyKey, correlationId, payload);
    }

    private PlanningOperationResponse startCoordinated(UUID org, String type, String key, UUID correlationId, ObjectNode payload) {
        UUID correlation = correlationId == null ? UUID.randomUUID() : correlationId;
        UUID operationId = UUID.randomUUID();
        String fingerprint = fingerprint(mapper.createObjectNode().put("operationType", type).set("payload", payload));
        PlanningOperationResponse operation = transactionTemplate.execute(tx -> operations.createOrGet(org, operationActor, type, key.trim(), fingerprint, correlation, operationId, payload));
        if (Set.of("COMPLETED", "COMPENSATED").contains(operation.status())) return operation;
        runUnified(org, operation.id());
        return operations.find(org, operation.id()).orElseThrow();
    }

    @Scheduled(fixedDelayString = "${teamflow.saga.poll-ms:1000}")
    public void recoverUnifiedSagas() {
        if (operations == null || transactionTemplate == null || sagaSteps == null) return;
        try {
            operations.claimNextSaga(sagaOwner(), OffsetDateTime.now(), sagaLease()).ifPresent(this::runClaimedSaga);
        } catch (DataAccessException ignored) {
            // Database interruption is retried on the next poll; it must not stop the scheduler.
        }
    }

    private void runUnified(UUID org, UUID operationId) {
        operations.claim(org, operationId, sagaOwner(), OffsetDateTime.now(), sagaLease()).ifPresent(this::runClaimedSaga);
    }

    private void runClaimedSaga(PlanningOperationResponse operation) {
        UUID org = operation.organizationId(); UUID id = operation.id(); String owner = sagaOwner();
        try {
            if ("COMPENSATE_PROJECT".equals(operation.currentStep())) {
                // A lost response may leave the remote logical delete committed while
                // Planning Service only knows that its result is uncertain. Replay the
                // same idempotent compensation before attempting any other saga step.
                if (operation.operationType().startsWith("UPDATE_UNIFIED_PROJECT")
                        || operation.operationType().startsWith("DELETE_UNIFIED_PROJECT")
                        || operation.operationType().startsWith("RESTORE_UNIFIED_PROJECT")) {
                    coordinatedCompensateOrRecover(operation, owner, new IllegalStateException("Replaying persisted coordinated compensation"));
                } else {
                    compensateOrRecover(operation, owner, new IllegalStateException("Replaying persisted compensation"));
                }
                return;
            }
            if (operation.operationType().startsWith("UPDATE_UNIFIED_PROJECT")
                    || operation.operationType().startsWith("DELETE_UNIFIED_PROJECT")
                    || operation.operationType().startsWith("RESTORE_UNIFIED_PROJECT")) {
                runCoordinatedProject(operation, owner);
                return;
            }
            UnifiedProjectRequest request = mapper.convertValue(operationRequest(org, id), UnifiedProjectRequest.class);
            UUID correlation = operation.correlationId();
            sagaSteps.ensure(org, id, "CREATE_PROJECT", "REMOTE_CREATE_PROJECT");
            RemoteProject project = remoteProjectStep(org, operation, request, correlation, owner);
            operations.recordProject(org, id, owner, project.id(), project.revision());
            sagaSteps.ensure(org, id, "PERSIST_ALLOCATIONS", "LOCAL_ALLOCATIONS");
            List<PreparedParticipation> prepared = prepareParticipations(org, project, request);
            List<AllocationResponse> allocations;
            Optional<PlanningOperationStepRepository.Step> savedStep = sagaSteps.find(org, id, "PERSIST_ALLOCATIONS");
            List<AllocationResponse> existing = repo.allocations(org, project.id(), null, null, null, null);
            if (savedStep.isPresent() && "COMPLETED".equals(savedStep.get().status())) {
                allocations = mapper.convertValue(savedStep.get().result(), mapper.getTypeFactory().constructCollectionType(List.class, AllocationResponse.class));
            } else if (savedStep.isPresent() && "PROCESSING".equals(savedStep.get().status()) && existing.size() >= prepared.size()) {
                allocations = existing;
                sagaSteps.complete(org, id, "PERSIST_ALLOCATIONS", mapper.valueToTree(allocations));
            } else {
                sagaSteps.resetExpired(org, id, "PERSIST_ALLOCATIONS");
                sagaSteps.processing(org, id, "PERSIST_ALLOCATIONS", owner, OffsetDateTime.now().plus(sagaLeaseDuration));
                allocations = transactionTemplate.execute(tx -> {
                    repo.lockOrganization(org);
                    List<AllocationResponse> values = new ArrayList<>();
                    for (PreparedParticipation item : prepared) values.add(repo.saveAllocation(org, item.request(), item.members(), item.periodMode()));
                    return values;
                });
                sagaSteps.complete(org, id, "PERSIST_ALLOCATIONS", mapper.valueToTree(allocations));
            }
            List<AllocationResponse> evaluated = new ArrayList<>();
            for (AllocationResponse allocation : allocations) evaluated.add(refreshDiagnostics(org, allocation).allocation());
            String status = evaluated.stream().anyMatch(value -> !diagnostics.active(org, value.id()).isEmpty()) ? "SAVED_WITH_CONFLICTS" : evaluated.isEmpty() ? "SAVED_WITH_PENDING" : "SAVED";
            UnifiedProjectResponse result = new UnifiedProjectResponse(project, evaluated, status, "COMPLETE");
            if (!operations.completeOwned(org, id, owner, 200, mapper.valueToTree(result), "COMPLETED")) throw new IllegalStateException("Saga ownership was lost before completion");
        } catch (RemoteDependencyException dependency) {
            retrySaga(org, id, owner, dependency);
        } catch (OperationInProgressException ignored) {
            // Another owner still holds a step lease; the polling executor will retry later.
        } catch (RuntimeException failure) {
            compensateOrRecover(operation, owner, failure);
        }
    }

    private void runCoordinatedProject(PlanningOperationResponse operation, String owner) {
        UUID org = operation.organizationId(); UUID id = operation.id();
        try {
            ObjectNode payload = (ObjectNode) operationRequest(org, id);
            payload.put("_operationId", id.toString());
            UUID projectId = UUID.fromString(payload.path("projectId").asText());
            long expected = payload.path("expectedProjectRevision").asLong(-1);
            if (expected < 0) throw new IllegalArgumentException("expectedProjectRevision is required");
            String type = operation.operationType();

            sagaSteps.ensure(org, id, "COORDINATED_REMOTE", "REMOTE_PROJECT_CHANGE");
            RemoteProject changed;
            Optional<PlanningOperationStepRepository.Step> remoteStep = sagaSteps.find(org, id, "COORDINATED_REMOTE");
            if (remoteStep.isPresent() && "COMPLETED".equals(remoteStep.get().status())) {
                changed = mapper.convertValue(remoteStep.get().result(), RemoteProject.class);
            } else {
                sagaSteps.ensure(org, id, "COORDINATED_BEFORE", "REMOTE_PROJECT_SNAPSHOT");
                RemoteProject before = null;
                if (!type.startsWith("RESTORE")) {
                    before = requireProjects().get(org, projectId);
                    if (sagaSteps.find(org, id, "COORDINATED_BEFORE").filter(step -> "COMPLETED".equals(step.status())).isEmpty()) {
                        sagaSteps.processing(org, id, "COORDINATED_BEFORE", owner, OffsetDateTime.now().plus(sagaLease()));
                        sagaSteps.complete(org, id, "COORDINATED_BEFORE", mapper.valueToTree(before));
                    }
                }
                sagaSteps.resetExpired(org, id, "COORDINATED_REMOTE");
                if (!sagaSteps.processing(org, id, "COORDINATED_REMOTE", owner, OffsetDateTime.now().plus(sagaLease()))) throw new OperationInProgressException("Coordinated remote step is already owned");
                if (type.startsWith("DELETE")) {
                    changed = requireProjects().delete(org, projectId, id + ":project", operation.correlationId(), expected);
                } else if (type.startsWith("RESTORE")) {
                    changed = requireProjects().restore(org, projectId, id + ":project", operation.correlationId(), expected);
                } else {
                    changed = requireProjects().update(org, projectId, projectUpdateBody(before, payload), expected, id + ":project", operation.correlationId());
                }
                sagaSteps.complete(org, id, "COORDINATED_REMOTE", mapper.valueToTree(changed));
                operations.recordProject(org, id, owner, changed.id(), changed.revision());
            }

            sagaSteps.ensure(org, id, "COORDINATED_LOCAL", "LOCAL_PARTICIPATIONS");
            List<AllocationResponse> allocations;
            Optional<PlanningOperationStepRepository.Step> localStep = sagaSteps.find(org, id, "COORDINATED_LOCAL");
            if (localStep.isPresent() && "COMPLETED".equals(localStep.get().status())) {
                allocations = mapper.convertValue(localStep.get().result(), mapper.getTypeFactory().constructCollectionType(List.class, AllocationResponse.class));
            } else {
                sagaSteps.resetExpired(org, id, "COORDINATED_LOCAL");
                if (!sagaSteps.processing(org, id, "COORDINATED_LOCAL", owner, OffsetDateTime.now().plus(sagaLease()))) throw new OperationInProgressException("Coordinated local step is already owned");
                allocations = transactionTemplate.execute(tx -> applyCoordinatedLocal(org, projectId, payload, type));
                sagaSteps.complete(org, id, "COORDINATED_LOCAL", mapper.valueToTree(allocations));
            }
            List<AllocationResponse> evaluated = allocations.stream().filter(a -> !"CANCELLED".equals(a.status())).map(a -> refreshDiagnostics(org, a).allocation()).toList();
            String persistence = type.startsWith("DELETE") ? "SAVED" : evaluated.stream().anyMatch(a -> !diagnostics.active(org, a.id()).isEmpty()) ? "SAVED_WITH_CONFLICTS" : evaluated.isEmpty() ? "SAVED_WITH_PENDING" : "SAVED";
            CoordinatedProjectResponse result = new CoordinatedProjectResponse(changed, evaluated, persistence, "COMPLETE");
            if (!operations.completeOwned(org, id, owner, 200, mapper.valueToTree(result), "COMPLETED")) throw new IllegalStateException("Saga ownership was lost before completion");
        } catch (RemoteDependencyException dependency) {
            retrySaga(org, id, owner, dependency);
        } catch (OperationInProgressException ignored) {
            // The executor that owns the step will finish it; another poll can retry later.
        } catch (RuntimeException failure) {
            coordinatedCompensateOrRecover(operation, owner, failure);
        }
    }

    private void coordinatedCompensateOrRecover(PlanningOperationResponse initial, String owner, RuntimeException failure) {
        UUID org = initial.organizationId(); UUID id = initial.id();
        PlanningOperationResponse current = operations.find(org, id).orElse(initial);
        Optional<PlanningOperationStepRepository.Step> remoteStep = sagaSteps.find(org, id, "COORDINATED_REMOTE");
        Optional<PlanningOperationStepRepository.Step> beforeStep = sagaSteps.find(org, id, "COORDINATED_BEFORE");
        if (remoteStep.isEmpty() || !"COMPLETED".equals(remoteStep.get().status())
                || beforeStep.isEmpty() || beforeStep.get().result() == null) {
            operations.failOwned(org, id, owner, "RECOVERY_REQUIRED", "COORDINATED_OPERATION_INCOMPLETE", failure.getMessage());
            return;
        }
        if (!operations.setCompensating(org, id, owner)) return;
        sagaSteps.ensure(org, id, "COORDINATED_COMPENSATE", "REMOTE_PROJECT_COMPENSATION");
        Optional<PlanningOperationStepRepository.Step> compensation = sagaSteps.find(org, id, "COORDINATED_COMPENSATE");
        if (compensation.isPresent() && "COMPLETED".equals(compensation.get().status())) {
            operations.failOwned(org, id, owner, "COMPENSATED", "COORDINATED_COMPENSATED", failure.getMessage());
            return;
        }
        try {
            sagaSteps.resetExpired(org, id, "COORDINATED_COMPENSATE");
            if (!sagaSteps.processing(org, id, "COORDINATED_COMPENSATE", owner, OffsetDateTime.now().plus(sagaLease()))) {
                throw new OperationInProgressException("Coordinated compensation is already owned");
            }
            RemoteProject changed = mapper.convertValue(remoteStep.get().result(), RemoteProject.class);
            RemoteProject before = mapper.convertValue(beforeStep.get().result(), RemoteProject.class);
            requireProjects().update(org, changed.id(), projectBodyFromRemote(before), changed.revision(), id + ":compensation", current.correlationId());
            sagaSteps.complete(org, id, "COORDINATED_COMPENSATE", mapper.valueToTree(before));
            operations.failOwned(org, id, owner, "COMPENSATED", "COORDINATED_COMPENSATED", failure.getMessage());
        } catch (RemoteRevisionConflictException exception) {
            operations.failOwned(org, id, owner, "RECOVERY_REQUIRED", "COORDINATED_COMPENSATION_STALE_REVISION", exception.getMessage());
        } catch (RemoteDependencyException exception) {
            operations.failOwned(org, id, owner, "RECOVERY_REQUIRED", "COORDINATED_COMPENSATION_UNCONFIRMED", exception.getMessage());
        } catch (OperationInProgressException ignored) {
            // The current owner remains responsible for the compensation step.
        }
    }

    private Map<String, Object> projectUpdateBody(RemoteProject current, ObjectNode payload) {
        String mode = payload.path("mode").asText("UPDATE").toUpperCase();
        LocalDate start = payload.hasNonNull("plannedStartDate") ? LocalDate.parse(payload.get("plannedStartDate").asText()) : current.plannedStartDate();
        LocalDate end = payload.hasNonNull("plannedEndDate") ? LocalDate.parse(payload.get("plannedEndDate").asText()) : current.plannedEndDate();
        if ("MOVE".equals(mode)) {
            if (!payload.hasNonNull("plannedStartDate")) throw new IllegalArgumentException("MOVE requires plannedStartDate");
            long shift = java.time.temporal.ChronoUnit.DAYS.between(current.plannedStartDate(), start);
            end = current.plannedEndDate().plusDays(shift);
        }
        if (end.isBefore(start)) throw new IllegalArgumentException("Project period is invalid");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("identification", text(payload, "identification", current.identification()));
        body.put("client", text(payload, "client", current.client()));
        body.put("description", text(payload, "description", current.description()));
        body.put("plannedStartDate", start); body.put("plannedEndDate", end);
        body.put("estimatedDurationDays", payload.has("estimatedDurationDays") ? payload.get("estimatedDurationDays").isNull() ? null : payload.get("estimatedDurationDays").asInt() : current.estimatedDurationDays());
        body.put("localities", payload.hasNonNull("localities") ? payload.get("localities") : current.localities());
        body.put("competencies", current.competencies()); body.put("qualifications", current.qualifications()); body.put("services", current.services());
        body.put("priority", text(payload, "priority", current.priority()));
        body.put("continuousExecution", payload.has("continuousExecution") ? payload.get("continuousExecution").asBoolean() : current.continuousExecution());
        body.put("desiredPeople", payload.has("desiredPeople") ? payload.get("desiredPeople").isNull() ? null : payload.get("desiredPeople").asInt() : current.desiredPeople());
        return body;
    }

    private Map<String, Object> projectBodyFromRemote(RemoteProject project) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("identification", project.identification());
        body.put("client", project.client());
        body.put("description", project.description());
        body.put("plannedStartDate", project.plannedStartDate());
        body.put("plannedEndDate", project.plannedEndDate());
        body.put("estimatedDurationDays", project.estimatedDurationDays());
        body.put("localities", project.localities());
        body.put("competencies", project.competencies());
        body.put("qualifications", project.qualifications());
        body.put("services", project.services());
        body.put("priority", project.priority());
        body.put("continuousExecution", project.continuousExecution());
        body.put("desiredPeople", project.desiredPeople());
        return body;
    }

    private String text(ObjectNode payload, String field, String fallback) { return payload.has(field) && !payload.get(field).isNull() ? payload.get(field).asText() : fallback; }

    private List<AllocationResponse> applyCoordinatedLocal(UUID org, UUID projectId, ObjectNode payload, String operationType) {
        List<AllocationResponse> current = repo.projectAllocations(org, projectId).stream().filter(a -> !"CANCELLED".equals(a.status())).toList();
        if (operationType.startsWith("DELETE") || operationType.startsWith("RESTORE")) return current;
        String mode = payload.path("mode").asText("UPDATE").toUpperCase();
        RemoteProject before = sagaBeforeProject(org, payload);
        LocalDate inheritedStart = null;
        LocalDate inheritedEnd = null;
        if ("MOVE".equals(mode)) {
            LocalDate requestedStart = LocalDate.parse(payload.path("plannedStartDate").asText());
            long shift = java.time.temporal.ChronoUnit.DAYS.between(before.plannedStartDate(), requestedStart);
            for (AllocationResponse allocation : current) repo.updatePeriod(org, allocation.id(), allocation.startDate().plusDays(shift), allocation.endDate().plusDays(shift), allocation.periodMode(), allocation.revision());
            inheritedStart = requestedStart;
            inheritedEnd = before.plannedEndDate().plusDays(shift);
        } else if ("RESIZE".equals(mode)) {
            if (!payload.hasNonNull("plannedStartDate") || !payload.hasNonNull("plannedEndDate")) throw new IllegalArgumentException("RESIZE requires a project period");
            LocalDate start = LocalDate.parse(payload.get("plannedStartDate").asText()); LocalDate end = LocalDate.parse(payload.get("plannedEndDate").asText());
            for (AllocationResponse allocation : current) if ("INHERITED".equals(allocation.periodMode())) repo.updatePeriod(org, allocation.id(), start, end, allocation.periodMode(), allocation.revision());
            inheritedStart = start;
            inheritedEnd = end;
        }
        if (payload.has("participations") && !payload.get("participations").isNull()) {
            List<AllocationResponse> refreshed = ("MOVE".equals(mode) || "RESIZE".equals(mode))
                    ? repo.projectAllocations(org, projectId).stream().filter(a -> !"CANCELLED".equals(a.status())).toList()
                    : current;
            syncParticipations(org, projectId, refreshed, payload.get("participations"), inheritedStart, inheritedEnd);
        }
        return repo.projectAllocations(org, projectId).stream().filter(a -> !"CANCELLED".equals(a.status())).toList();
    }

    private RemoteProject sagaBeforeProject(UUID org, ObjectNode payload) {
        UUID operationId = UUID.fromString(payload.path("_operationId").asText());
        return sagaSteps.find(org, operationId, "COORDINATED_BEFORE")
                .map(step -> mapper.convertValue(step.result(), RemoteProject.class))
                .orElseThrow(() -> new IllegalStateException("Coordinated project snapshot is unavailable"));
    }

    private void syncParticipations(UUID org, UUID projectId, List<AllocationResponse> current, JsonNode desired, LocalDate inheritedStart, LocalDate inheritedEnd) {
        Set<String> retained = new HashSet<>();
        for (JsonNode item : desired) {
            String type = normalizeType(item.path("resourceType").asText()); UUID resource = UUID.fromString(item.path("resourceId").asText());
            validateResourceReference(org, type, resource); validateDates(LocalDate.parse(item.path("startDate").asText()), LocalDate.parse(item.path("endDate").asText()));
            String key = type + ":" + resource; retained.add(key);
            AllocationResponse existing = current.stream().filter(a -> key.equals(a.resourceType() + ":" + a.resourceId())).findFirst().orElse(null);
            String mode = resolveParticipationPeriodMode(item, existing);
            LocalDate start = LocalDate.parse(item.path("startDate").asText());
            LocalDate end = LocalDate.parse(item.path("endDate").asText());
            if ("INHERITED".equals(mode) && inheritedStart != null && inheritedEnd != null) {
                start = inheritedStart;
                end = inheritedEnd;
            }
            AllocationRequest allocation = new AllocationRequest(projectId, type, resource, start, end, false);
            if (existing == null) repo.saveAllocation(org, allocation, snapshotMembers(org, allocation), mode);
            else repo.updateDirectAllocation(org, existing.id(), new DirectAllocationUpdateRequest(projectId, type, resource, allocation.startDate(), allocation.endDate(), mode, existing.revision()), snapshotMembers(org, allocation));
        }
        for (AllocationResponse allocation : current) if (!retained.contains(allocation.resourceType() + ":" + allocation.resourceId())) repo.cancelDirectAllocation(org, allocation.id(), allocation.revision());
    }

    public static String resolveParticipationPeriodMode(JsonNode item, AllocationResponse existing) {
        if (item.hasNonNull("periodMode")) return item.get("periodMode").asText().toUpperCase();
        return existing == null || existing.periodMode() == null ? "CUSTOM" : existing.periodMode().toUpperCase();
    }

    private RemoteProject remoteProjectStep(UUID org, PlanningOperationResponse operation, UnifiedProjectRequest request, UUID correlation, String owner) {
        String key = operation.id() + ":project"; sagaSteps.ensure(org, operation.id(), "CREATE_PROJECT", "REMOTE_CREATE_PROJECT");
        Optional<PlanningOperationStepRepository.Step> prior = sagaSteps.find(org, operation.id(), "CREATE_PROJECT");
        if (prior.isPresent() && "COMPLETED".equals(prior.get().status())) return mapper.convertValue(prior.get().result(), RemoteProject.class);
        sagaSteps.resetExpired(org, operation.id(), "CREATE_PROJECT");
        if (!sagaSteps.processing(org, operation.id(), "CREATE_PROJECT", owner, OffsetDateTime.now().plus(sagaLease()))) throw new OperationInProgressException("Project creation step is already owned");
        Map<String,Object> body = new LinkedHashMap<>(); body.put("identification", request.identification()); body.put("client", request.client()); body.put("description", request.description()); body.put("plannedStartDate", request.plannedStartDate()); body.put("plannedEndDate", request.plannedEndDate()); body.put("estimatedDurationDays", request.estimatedDurationDays()); body.put("priority", request.priority()); body.put("continuousExecution", request.continuousExecution()); body.put("desiredPeople", request.desiredPeople()); body.put("localities", request.localities() == null ? List.of() : request.localities().stream().map(v -> Map.of("identification", v.identification())).toList());
        RemoteProject project = requireProjects().create(org, body, key, correlation);
        sagaSteps.complete(org, operation.id(), "CREATE_PROJECT", mapper.valueToTree(project));
        return project;
    }

    private List<PreparedParticipation> prepareParticipations(UUID org, RemoteProject project, UnifiedProjectRequest request) {
        List<PreparedParticipation> values = new ArrayList<>();
        for (UnifiedProjectRequest.UnifiedParticipation p : Optional.ofNullable(request.participations()).orElse(List.of())) {
            String type = normalizeType(p.resourceType()); validateDates(p.startDate(), p.endDate()); validateResourceReference(org, type, p.resourceId());
            AllocationRequest allocation = new AllocationRequest(project.id(), type, p.resourceId(), p.startDate(), p.endDate(), false);
            Set<UUID> members = snapshotMembers(org, allocation);
            values.add(new PreparedParticipation(allocation, members, p.periodMode() == null ? "INHERITED" : p.periodMode().toUpperCase()));
        }
        return values;
    }

    private JsonNode operationRequest(UUID org, UUID id) { return operations.requestBody(org, id).orElseThrow(() -> new IllegalStateException("Saga request body is unavailable")); }

    private void retrySaga(UUID org, UUID id, String owner, RuntimeException failure) {
        PlanningOperationResponse current = operations.find(org, id).orElseThrow();
        int attempt = current.attemptCount() == null ? 1 : current.attemptCount();
        if (attempt >= sagaRetryPolicy.maxAttempts()) {
            operations.failOwned(org, id, owner, current.projectId() == null ? "FAILED" : "RECOVERY_REQUIRED", "RETRY_EXHAUSTED", failure.getMessage());
            return;
        }
        OffsetDateTime next = OffsetDateTime.now().plus(sagaRetryPolicy.delay(attempt, new Random(id.getLeastSignificantBits() ^ attempt)));
        String step = current.operationType().startsWith("UPDATE_UNIFIED_PROJECT")
                || current.operationType().startsWith("DELETE_UNIFIED_PROJECT")
                || current.operationType().startsWith("RESTORE_UNIFIED_PROJECT")
                ? "COORDINATED_REMOTE" : "CREATE_PROJECT";
        sagaSteps.retry(org, id, step, next, "REMOTE_DEPENDENCY_UNAVAILABLE", failure.getMessage());
        operations.retryOwned(org, id, owner, next, "REMOTE_DEPENDENCY_UNAVAILABLE", failure.getMessage());
    }

    private void compensateOrRecover(PlanningOperationResponse initial, String owner, RuntimeException failure) {
        UUID org = initial.organizationId(), id = initial.id();
        PlanningOperationResponse current = operations.find(org, id).orElse(initial);
        if (current.projectId() == null || current.projectRevision() == null) {
            operations.failOwned(org, id, owner, "FAILED", "STRUCTURAL_FAILURE", failure.getMessage());
            return;
        }
        if (!operations.setCompensating(org, id, owner)) return;
        String key = id + ":compensation";
        try {
            requireProjects().delete(org, current.projectId(), key, current.correlationId(), current.projectRevision());
            operations.failOwned(org, id, owner, "COMPENSATED", "SAGA_COMPENSATED", failure.getMessage());
        } catch (RemoteRevisionConflictException exception) {
            operations.failOwned(org, id, owner, "RECOVERY_REQUIRED", "COMPENSATION_STALE_REVISION", exception.getMessage());
        } catch (RemoteDependencyException exception) {
            operations.failOwned(org, id, owner, "RECOVERY_REQUIRED", "COMPENSATION_UNCONFIRMED", exception.getMessage());
        }
    }

    private String sagaOwner() { return sagaOwnerId; }
    private Duration sagaLease() { return sagaLeaseDuration; }
    private record PreparedParticipation(AllocationRequest request, Set<UUID> members, String periodMode) {}

    public DirectAllocationResponse updateDirect(UUID org, UUID id, DirectAllocationUpdateRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        DirectAllocationUpdateRequest normalized = normalizeDirect(request);
        return executeOperation(org, "UPDATE_DIRECT_ALLOCATION", idempotencyKey, correlationId, Map.of("allocationId", id, "request", normalized), DirectAllocationResponse.class, () -> {
            repo.lockOrganization(org);
            AllocationResponse current = repo.allocation(org, id).orElseThrow(() -> new NoSuchElementException("Allocation not found"));
            AllocationRequest allocationRequest = new AllocationRequest(normalized.projectId(), normalized.resourceType(), normalized.resourceId(), normalized.startDate(), normalized.endDate(), false);
            validateReferences(org, allocationRequest);
            AllocationResponse allocation = repo.updateDirectAllocation(org, id, normalized, snapshotMembers(org, allocationRequest));
            DirectAllocationResponse result = refreshDiagnostics(org, allocation);
            refreshRelatedDiagnostics(org, result.diagnostics());
            return result;
        });
    }

    public DirectAllocationResponse deleteDirect(UUID org, UUID id, DirectAllocationDeleteRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        return executeOperation(org, "DELETE_DIRECT_ALLOCATION", idempotencyKey, correlationId, Map.of("allocationId", id, "expectedRevision", request.expectedRevision()), DirectAllocationResponse.class, () -> {
            repo.lockOrganization(org);
            AllocationResponse current = repo.allocation(org, id).orElseThrow(() -> new NoSuchElementException("Allocation not found"));
            Set<UUID> related = diagnostics.active(org, id).stream().flatMap(d -> d.relatedCommitmentIds().stream()).collect(Collectors.toCollection(LinkedHashSet::new));
            repo.cancelDirectAllocation(org, id, request.expectedRevision());
            diagnostics.clear(org, id);
            refreshRelatedDiagnostics(org, related);
            AllocationResponse cancelled = repo.allocation(org, id).orElseThrow();
            ObjectNode deleteDetails = mapper.createObjectNode()
                    .put("previousRevision", current.revision())
                    .put("newRevision", cancelled.revision());
            deleteDetails.set("stateBefore", mapper.valueToTree(current));
            deleteDetails.set("stateAfter", mapper.valueToTree(cancelled));
            repo.log(org, "DIRECT_DELETE", "ALLOCATION", id, deleteDetails);
            return new DirectAllocationResponse(cancelled, List.of(), "SAVED", "COMPLETE");
        });
    }

    public List<OperationalDiagnosticResponse> diagnostics(UUID org, UUID allocationId) {
        return diagnostics == null ? List.of() : diagnostics.active(org, allocationId);
    }

    public TransportResponse createDirectTransport(UUID org, DirectTransportRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        validateDirectTransport(request.resourceType(), request.resourceId(), request.origin(), request.destination(), request.startDate(), request.durationDays());
        return executeOperation(org, "CREATE_DIRECT_TRANSPORT", idempotencyKey, correlationId, request, TransportResponse.class, () -> {
            repo.lockOrganization(org);
            validateResourceReference(org, normalizeType(request.resourceType()), request.resourceId());
            validateProjectContext(org, request.originProjectId(), request.destinationProjectId());
            TransportResponse transport = repo.saveTransport(org, new TransportRequest(normalizeType(request.resourceType()), request.resourceId(), request.origin().trim(), request.destination().trim(), request.startDate(), request.durationDays(), request.originProjectId(), request.destinationProjectId()));
            refreshDiagnosticsForResource(org, transport.resourceType(), transport.resourceId());
            return transport;
        });
    }

    public TransportResponse updateDirectTransport(UUID org, UUID id, DirectTransportUpdateRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        validateDirectTransport(request.resourceType(), request.resourceId(), request.origin(), request.destination(), request.startDate(), request.durationDays());
        return executeOperation(org, "UPDATE_DIRECT_TRANSPORT", idempotencyKey, correlationId, Map.of("transportId", id, "request", request), TransportResponse.class, () -> {
            repo.lockOrganization(org);
            validateResourceReference(org, normalizeType(request.resourceType()), request.resourceId());
            validateProjectContext(org, request.originProjectId(), request.destinationProjectId());
            TransportResponse transport = repo.updateDirectTransport(org, id, request);
            refreshDiagnosticsForResource(org, transport.resourceType(), transport.resourceId());
            return transport;
        });
    }

    public TransportResponse deleteDirectTransport(UUID org, UUID id, DirectAllocationDeleteRequest request, String idempotencyKey, UUID correlationId) {
        requireIdempotencyKey(idempotencyKey);
        return executeOperation(org, "DELETE_DIRECT_TRANSPORT", idempotencyKey, correlationId, Map.of("transportId", id, "expectedRevision", request.expectedRevision()), TransportResponse.class, () -> {
            repo.lockOrganization(org);
            TransportResponse current = repo.transport(org, id).orElseThrow(() -> new NoSuchElementException("Transport not found"));
            repo.cancelDirectTransport(org, id, request.expectedRevision());
            refreshDiagnosticsForResource(org, current.resourceType(), current.resourceId());
            return repo.transport(org, id).orElseThrow();
        });
    }

    private void validateDirectTransport(String resourceType, UUID resourceId, String origin, String destination, LocalDate startDate, Integer durationDays) {
        validateResource(normalizeType(resourceType));
        validateDates(startDate, startDate);
        if (resourceId == null || origin == null || origin.isBlank() || destination == null || destination.isBlank()) throw new IllegalArgumentException("Transport resource and route are required");
        if (origin.trim().equalsIgnoreCase(destination.trim())) throw new IllegalArgumentException("origin and destination must differ");
        if (durationDays != null && durationDays < 1) throw new IllegalArgumentException("durationDays must be positive");
    }

    private void validateProjectContext(UUID org, UUID originProjectId, UUID destinationProjectId) {
        if (projects == null) return;
        if (originProjectId != null) requireProjects().get(org, originProjectId);
        if (destinationProjectId != null) requireProjects().get(org, destinationProjectId);
    }

    private void refreshDiagnosticsForResource(UUID org, String resourceType, UUID resourceId) {
        for (AllocationResponse allocation : repo.allocations(org, null, resourceType, resourceId, null, null)) {
            if (!"CANCELLED".equals(allocation.status())) refreshDiagnostics(org, allocation);
        }
    }

    private DirectAllocationResponse refreshDiagnostics(UUID org, AllocationResponse allocation) {
        AllocationRequest request = new AllocationRequest(allocation.projectId(), allocation.resourceType(), allocation.resourceId(), allocation.startDate(), allocation.endDate(), false);
        List<ConflictResponse> conflicts;
        try {
            conflicts = conflictsExcluding(org, request, allocation.id());
        } catch (RemoteDependencyException exception) {
            diagnostics.replaceIncomplete(org, allocation.id(), allocation.projectId(), repo.currentRevision(org),
                    "A avaliação operacional não foi concluída porque uma dependência remota não respondeu com dados completos.");
            repo.log(org, "DIRECT_DIAGNOSTICS_INCOMPLETE", "ALLOCATION", allocation.id(),
                    mapper.createObjectNode().put("evaluationStatus", "INCOMPLETE").put("reason", exception.getMessage()));
            return new DirectAllocationResponse(allocation, diagnostics.active(org, allocation.id()), "SAVED_WITH_INCOMPLETE_EVALUATION", "INCOMPLETE");
        }
        diagnostics.replaceActive(org, allocation.id(), allocation.projectId(), repo.currentRevision(org), conflicts);
        ObjectNode details = mapper.createObjectNode().put("diagnosticCount", conflicts.size()).put("evaluationStatus", conflicts.isEmpty() ? "COMPLETE" : "COMPLETE_WITH_DIAGNOSTICS");
        repo.log(org, "DIRECT_DIAGNOSTICS_RECONCILED", "ALLOCATION", allocation.id(), details);
        return new DirectAllocationResponse(allocation, diagnostics.active(org, allocation.id()), conflicts.isEmpty() ? "SAVED" : "SAVED_WITH_CONFLICTS", "COMPLETE");
    }

    private void refreshRelatedDiagnostics(UUID org, List<OperationalDiagnosticResponse> currentDiagnostics) {
        refreshRelatedDiagnostics(org, currentDiagnostics.stream().flatMap(diagnostic -> diagnostic.relatedCommitmentIds().stream()).collect(Collectors.toCollection(LinkedHashSet::new)));
    }

    private void refreshRelatedDiagnostics(UUID org, Collection<UUID> relatedIds) {
        for (UUID relatedId : relatedIds) {
            AllocationResponse allocation = repo.allocation(org, relatedId).orElse(null);
            if (allocation == null || "CANCELLED".equals(allocation.status())) continue;
            AllocationRequest request = new AllocationRequest(allocation.projectId(), allocation.resourceType(), allocation.resourceId(), allocation.startDate(), allocation.endDate(), false);
            try {
                diagnostics.replaceActive(org, allocation.id(), allocation.projectId(), repo.currentRevision(org), conflictsExcluding(org, request, allocation.id()));
            } catch (RemoteDependencyException exception) {
                diagnostics.replaceIncomplete(org, allocation.id(), allocation.projectId(), repo.currentRevision(org),
                        "A reconciliação deste compromisso depende de dados remotos que não estão disponíveis.");
                repo.log(org, "DIRECT_DIAGNOSTICS_INCOMPLETE", "ALLOCATION", allocation.id(),
                        mapper.createObjectNode().put("evaluationStatus", "INCOMPLETE").put("reason", exception.getMessage()));
            }
        }
    }

    private DirectAllocationRequest normalizeDirect(DirectAllocationRequest request) {
        if (request == null) throw new IllegalArgumentException("Request is required");
        AllocationRequest allocation = normalize(new AllocationRequest(request.projectId(), request.resourceType(), request.resourceId(), request.startDate(), request.endDate(), false));
        validateDates(allocation.startDate(), allocation.endDate());
        validatePeriodMode(request.normalizedPeriodMode());
        return new DirectAllocationRequest(allocation.projectId(), allocation.resourceType(), allocation.resourceId(), allocation.startDate(), allocation.endDate(), request.normalizedPeriodMode());
    }

    private DirectAllocationUpdateRequest normalizeDirect(DirectAllocationUpdateRequest request) {
        if (request == null) throw new IllegalArgumentException("Request is required");
        AllocationRequest allocation = normalize(new AllocationRequest(request.projectId(), request.resourceType(), request.resourceId(), request.startDate(), request.endDate(), false));
        validateDates(allocation.startDate(), allocation.endDate());
        validatePeriodMode(request.normalizedPeriodMode());
        if (request.expectedRevision() < 0) throw new IllegalArgumentException("expectedRevision must not be negative");
        return new DirectAllocationUpdateRequest(allocation.projectId(), allocation.resourceType(), allocation.resourceId(), allocation.startDate(), allocation.endDate(), request.normalizedPeriodMode(), request.expectedRevision());
    }

    private void validatePeriodMode(String value) {
        if (!Set.of("INHERITED", "CUSTOM").contains(value)) throw new IllegalArgumentException("periodMode must be INHERITED or CUSTOM");
    }

    private void requireIdempotencyKey(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Idempotency-Key is required for direct operations");
        if (value.trim().length() > 200) throw new IllegalArgumentException("Idempotency-Key must have at most 200 characters");
        if (operations == null || transactionTemplate == null || diagnostics == null) throw new IllegalStateException("Direct operation infrastructure is unavailable");
    }

    private <T> T executeOperation(UUID org, String type, String idempotencyKey, UUID correlationId, Object payload, Class<T> resultType, java.util.function.Supplier<T> action) {
        String key = idempotencyKey.trim();
        String fingerprint = fingerprint(mapper.createObjectNode().put("operationType", type).set("payload", mapper.valueToTree(payload)));
        UUID correlation = correlationId == null ? UUID.randomUUID() : correlationId;
        UUID operationId = UUID.randomUUID();
        try {
            return transactionTemplate.execute(status -> {
                PlanningOperationResponse operation = operations.createOrGet(org, operationActor, type, key, fingerprint, correlation, operationId);
                if (!operations.requestFingerprint(org, operation.id()).orElseThrow().equals(fingerprint)) throw new IdempotencyKeyConflictException("Idempotency-Key was already used with a different request");
                if ("COMPLETED".equals(operation.status())) return mapper.convertValue(operation.result(), resultType);
                if ("PROCESSING".equals(operation.status())) throw new OperationInProgressException("Operation is already in progress");
                if ("FAILED".equals(operation.status())) throw new OperationFailedException(operation.errorCode(), operation.errorMessage());
                operations.markProcessing(org, operation.id());
                T result = action.get();
                operations.complete(org, operation.id(), 200, mapper.valueToTree(result));
                return result;
            });
        } catch (IdempotencyKeyConflictException | OperationInProgressException | OperationFailedException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            recordOperationFailure(org, operationId, type, key, fingerprint, correlation, exception);
            throw exception;
        }
    }

    @Transactional
    public AllocationResponse create(UUID org, AllocationRequest request) {
        return createInternal(org, request);
    }

    public AllocationResponse create(UUID org, AllocationRequest request, String idempotencyKey, UUID correlationId) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) return createInternal(org, request);
        if (idempotencyKey.length() > 200) throw new IllegalArgumentException("Idempotency-Key must have at most 200 characters");
        if (operations == null || transactionTemplate == null) return createInternal(org, request);
        String key = idempotencyKey.trim();
        String fingerprint = fingerprint(mapper.createObjectNode().put("operationType", "CREATE_ALLOCATION").set("payload", mapper.valueToTree(normalize(request))));
        UUID correlation = correlationId == null ? UUID.randomUUID() : correlationId;
        UUID operationId = UUID.randomUUID();
        try {
            return transactionTemplate.execute(status -> {
                PlanningOperationResponse operation = operations.createOrGet(org, operationActor, "CREATE_ALLOCATION", key, fingerprint, correlation, operationId);
                String storedFingerprint = operations.requestFingerprint(org, operation.id()).orElseThrow();
                if (!storedFingerprint.equals(fingerprint)) throw new IdempotencyKeyConflictException("Idempotency-Key was already used with a different request");
                if ("COMPLETED".equals(operation.status())) return readResult(operation);
                if ("PROCESSING".equals(operation.status())) throw new OperationInProgressException("Operation is already in progress");
                if ("FAILED".equals(operation.status())) throw new OperationFailedException(operation.errorCode(), operation.errorMessage());
                operations.markProcessing(org, operation.id());
                AllocationResponse result = createInternal(org, request);
                operations.complete(org, operation.id(), 200, mapper.valueToTree(result));
                return result;
            });
        } catch (IdempotencyKeyConflictException | OperationInProgressException | OperationFailedException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            recordOperationFailure(org, operationId, "CREATE_ALLOCATION", key, fingerprint, correlation, exception);
            throw exception;
        }
    }

    private AllocationResponse createInternal(UUID org, AllocationRequest request) {
        AllocationRequest normalized = normalize(request);
        validateDates(normalized.startDate(), normalized.endDate());
        repo.lockOrganization(org);
        validateReferences(org, normalized);
        ensureNoUnresolved(conflicts(org, normalized));
        return repo.saveAllocation(org, normalized, snapshotMembers(org, normalized));
    }

    public PlanningOperationResponse operation(UUID org, UUID operationId) {
        return operations == null ? null : operations.find(org, operationId).orElseThrow(() -> new NoSuchElementException("Operation not found"));
    }

    public PlanningOperationResponse operationByKey(UUID org, String idempotencyKey) {
        return operations == null ? null : operations.findByKey(org, idempotencyKey).orElseThrow(() -> new NoSuchElementException("Operation not found"));
    }

    private AllocationResponse readResult(PlanningOperationResponse operation) {
        if (operation.result() == null) throw new IllegalStateException("Completed operation has no result");
        try { return mapper.treeToValue(operation.result(), AllocationResponse.class); }
        catch (Exception exception) { throw new IllegalStateException("Completed operation has an invalid result", exception); }
    }

    private void recordOperationFailure(UUID org, UUID operationId, String type, String key, String fingerprint, UUID correlation, RuntimeException exception) {
        if (operations == null || transactionTemplate == null) return;
        String status = exception instanceof RemoteDependencyException ? "RETRYABLE_FAILURE" : "FAILED";
        String code = exception instanceof RemoteDependencyException ? "REMOTE_DEPENDENCY_UNAVAILABLE" : "OPERATION_FAILED";
        transactionTemplate.executeWithoutResult(statusResult -> operations.recordFailure(org, operationId, operationActor, type, key, fingerprint, correlation, status, code, exception.getMessage()));
    }

    private String fingerprint(AllocationRequest request) {
        return fingerprint(mapper.valueToTree(request));
    }

    private String fingerprint(JsonNode request) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(mapper.writeValueAsBytes(request));
            StringBuilder value = new StringBuilder(64);
            for (byte item : digest) value.append(String.format("%02x", item));
            return value.toString();
        } catch (Exception exception) { throw new IllegalStateException("Could not fingerprint operation", exception); }
    }

    public List<AllocationResponse> list(UUID org, UUID project, String type, UUID resource, LocalDate from, LocalDate to) {
        return repo.allocations(org, project, normalizeType(type), resource, from, to);
    }

    @Transactional
    public AllocationResponse update(UUID org, UUID id, AllocationUpdateRequest request) {
        AllocationRequest normalized = normalize(new AllocationRequest(request.projectId(), request.resourceType(), request.resourceId(), request.startDate(), request.endDate(), request.fixed()));
        validateDates(normalized.startDate(), normalized.endDate());
        repo.lockOrganization(org);
        validateReferences(org, normalized);
        ensureNoUnresolved(conflictsExcluding(org, normalized, id));
        return repo.updateAllocation(org, id, new AllocationUpdateRequest(normalized.projectId(), normalized.resourceType(), normalized.resourceId(), normalized.startDate(), normalized.endDate(), normalized.fixed(), request.expectedUpdatedAt()), request.expectedUpdatedAt());
    }

    @Transactional
    public AllocationResponse fixed(UUID org, UUID id, boolean value, OffsetDateTime expectedUpdatedAt) {
        repo.lockOrganization(org);
        return repo.setFixed(org, id, value, expectedUpdatedAt);
    }

    @Transactional
    public void cancel(UUID org, UUID id, OffsetDateTime expectedUpdatedAt) { repo.lockOrganization(org); repo.cancel(org, id, expectedUpdatedAt); }

    @Transactional
    public TransportResponse transport(UUID org, TransportRequest request) {
        validateResource(request.resourceType());
        validateDates(request.startDate(), request.startDate());
        if (request.durationDays() != null && request.durationDays() < 1) throw new IllegalArgumentException("durationDays must be positive");
        repo.lockOrganization(org);
        validateResourceReference(org, request.resourceType(), request.resourceId());
        if (request.origin().trim().equalsIgnoreCase(request.destination().trim())) throw new IllegalArgumentException("origin and destination must differ");
        return repo.saveTransport(org, new TransportRequest(normalizeType(request.resourceType()), request.resourceId(), request.origin().trim(), request.destination().trim(), request.startDate(), request.durationDays()));
    }

    public List<TransportResponse> transports(UUID org) { return repo.transports(org); }

    @Transactional
    public TransportResponse updateTransport(UUID org, UUID id, TransportUpdateRequest request) {
        validateResource(request.resourceType());
        validateDates(request.startDate(), request.startDate());
        if (request.durationDays() != null && request.durationDays() < 1) throw new IllegalArgumentException("durationDays must be positive");
        repo.lockOrganization(org);
        validateResourceReference(org, request.resourceType(), request.resourceId());
        if (request.origin().trim().equalsIgnoreCase(request.destination().trim())) throw new IllegalArgumentException("origin and destination must differ");
        TransportResponse current = repo.transport(org, id).orElseThrow(() -> new NoSuchElementException("Transport not found"));
        return repo.updateTransport(org, id, new TransportUpdateRequest(request.resourceId(), normalizeType(request.resourceType()), request.origin().trim(), request.destination().trim(), request.startDate(), request.durationDays(), request.expectedUpdatedAt(),
                request.originProjectId() == null ? current.originProjectId() : request.originProjectId(),
                request.destinationProjectId() == null ? current.destinationProjectId() : request.destinationProjectId()), request.expectedUpdatedAt());
    }

    @Transactional
    public void cancelTransport(UUID org, UUID id, OffsetDateTime expectedUpdatedAt) { repo.lockOrganization(org); repo.cancelTransport(org, id, expectedUpdatedAt); }

    @Transactional
    public AllocationExceptionResponse exception(UUID org, UUID allocationId, AllocationExceptionRequest request) {
        repo.lockOrganization(org);
        AllocationResponse allocation = repo.allocation(org, allocationId).orElseThrow(() -> new NoSuchElementException("Allocation not found"));
        if (!"TEAM".equals(allocation.resourceType())) throw new IllegalArgumentException("Exceptions apply only to team allocations");
        if (request.endDate().isBefore(request.startDate())) throw new IllegalArgumentException("endDate must be on or after startDate");
        RemoteEmployee employee = requireTeams().getEmployee(org, request.employeeId());
        if (!employee.active()) throw new IllegalArgumentException("Inactive employees cannot be allocated");
        List<RemoteMembership> members = requireTeams().employeesForTeam(org, allocation.resourceId());
        if (members.stream().noneMatch(m -> m.employeeId().equals(employee.id()))) throw new IllegalArgumentException("Employee is not part of the allocated team");
        if ("REALLOCATE".equalsIgnoreCase(request.kind()) && request.targetProjectId() == null) throw new IllegalArgumentException("targetProjectId is required for REALLOCATE");
        return repo.saveException(org, allocationId, new AllocationExceptionRequest(request.employeeId(), request.kind().toUpperCase(), request.startDate(), request.endDate(), request.targetProjectId(), request.targetStartDate(), request.targetEndDate(), request.reason()));
    }

    public List<AllocationExceptionResponse> exceptions(UUID org, UUID allocationId) { return repo.exceptions(org, allocationId); }

    public List<ConflictResponse> conflicts(UUID org, AllocationRequest request) {
        AllocationRequest normalized = normalize(request);
        validateDates(normalized.startDate(), normalized.endDate());
        return conflictsExcluding(org, normalized, Set.of());
    }

    public AvailabilityResponse availability(UUID org, String resourceType, UUID resourceId, LocalDate from, LocalDate to) {
        validateDates(from, to); String type = normalizeType(resourceType); validateResource(type);
        List<ConflictResponse> conflicts = conflicts(org, new AllocationRequest(UUID.randomUUID(), type, resourceId, from, to, false));
        List<AvailabilityCommitment> commitments = conflicts.stream().filter(c -> c.commitmentIds() != null).flatMap(c -> c.commitmentIds().stream()).distinct().map(id -> new AvailabilityCommitment(id, "ALLOCATION", null, from, to, "CONFLICTING", false, cDescription(conflicts, id))).toList();
        List<String> reasons = conflicts.stream().map(ConflictResponse::description).distinct().toList();
        String status = conflicts.stream().anyMatch(c -> "BLOCKING".equals(c.severity())) ? "UNAVAILABLE" : conflicts.isEmpty() ? "AVAILABLE" : "PENDING";
        return new AvailabilityResponse(org, type, resourceId, from, to, status, reasons, commitments);
    }

    public List<ProposalResponse> proposals(UUID org) { return repo.proposals(org); }
    public ProposalResponse proposal(UUID org, UUID id) { return repo.proposal(org, id).orElseThrow(() -> new NoSuchElementException("Proposal not found")); }

    @Transactional
    public ProposalResponse generateProposal(UUID org) {
        requireClients();
        repo.lockOrganization(org);
        long baseRevision = repo.currentRevision(org);
        List<RemoteProject> projectList = projects.list(org).stream().sorted(projectComparator()).toList();
        List<RemoteTeam> teamList = teams.listTeams(org).stream().filter(RemoteTeam::active).sorted(Comparator.comparing(RemoteTeam::identification).thenComparing(RemoteTeam::id)).toList();
        List<RemoteEmployee> allEmployees = teams.listEmployees(org).stream()
                .sorted(Comparator.comparing(RemoteEmployee::identification).thenComparing(RemoteEmployee::id)).toList();
        List<RemoteEmployee> employeeList = allEmployees.stream().filter(RemoteEmployee::active).toList();
        ObjectNode compositionSnapshot = mapper.createObjectNode();
        Map<UUID, Set<UUID>> teamMembers = new LinkedHashMap<>();
        Map<UUID, List<RemoteMembership>> membershipsByTeam = new LinkedHashMap<>();
        for (RemoteTeam team : teamList) {
            ArrayNode members = compositionSnapshot.putArray(team.id().toString());
            List<RemoteMembership> memberships = requireTeams().employeesForTeam(org, team.id());
            membershipsByTeam.put(team.id(), memberships);
            List<UUID> orderedMemberIds = memberships.stream().map(RemoteMembership::employeeId).distinct()
                    .sorted(Comparator.comparing(UUID::toString)).toList();
            Set<UUID> memberIds = new LinkedHashSet<>(orderedMemberIds);
            teamMembers.put(team.id(), memberIds);
            orderedMemberIds.forEach(id -> members.add(id.toString()));
        }
        Map<UUID, List<RemoteMembership>> membershipsByEmployee = new LinkedHashMap<>();
        for (RemoteMembership membership : membershipsByTeam.values().stream().flatMap(Collection::stream).toList()) {
            membershipsByEmployee.computeIfAbsent(membership.employeeId(), ignored -> new ArrayList<>()).add(membership);
        }
        for (RemoteEmployee employee : allEmployees) {
            membershipsByEmployee.computeIfAbsent(employee.id(), id -> requireTeams().teamsForEmployee(org, id));
        }
        Map<UUID, List<RemoteUnavailability>> unavailabilityByEmployee = allEmployees.stream()
                .collect(Collectors.toMap(RemoteEmployee::id, employee -> requireTeams().unavailability(org, employee.id()), (a, b) -> a, LinkedHashMap::new));
        PlanningContext planningContext = new PlanningContext(
                teamList.stream().collect(Collectors.toMap(RemoteTeam::id, team -> team, (a, b) -> a, LinkedHashMap::new)),
                allEmployees.stream().collect(Collectors.toMap(RemoteEmployee::id, employee -> employee, (a, b) -> a, LinkedHashMap::new)),
                membershipsByTeam, membershipsByEmployee, unavailabilityByEmployee);
        ArrayNode items = mapper.createArrayNode(); ArrayNode unattended = mapper.createArrayNode();
        List<AllocationResponse> existing = repo.allocations(org, null, null, null, null, null).stream().filter(a -> !"CANCELLED".equals(a.status())).toList();
        existing.stream().filter(AllocationResponse::fixed).forEach(a -> items.add(itemNode(new ProposalItem(a.id(), "RETAIN", a.projectId(), a.projectId().toString(), a.resourceType(), a.resourceId(), a.resourceId().toString(), a.startDate(), a.endDate(), true, "FIXED", "Compromisso fixado preservado.", List.of()))));
        Set<UUID> flexibleIds = existing.stream().filter(a -> !a.fixed()).map(AllocationResponse::id).collect(Collectors.toSet());
        List<Occupancy> plannedOccupancies = new ArrayList<>();
        existing.stream().filter(AllocationResponse::fixed).forEach(a -> plannedOccupancies.add(new Occupancy(a.resourceType(), a.resourceId(), effectiveMembers(org, a), List.of(new Period(a.startDate(), a.endDate())))));
        int planned = 0;
        for (RemoteProject project : projectList) {
            PlanningWindow window = planningWindow(project);
            if (window == null) { unattended.add(unattendedNode(project, "Dados de início, duração ou prazo estão incompletos.", List.of("Completar o cadastro do projeto."))); continue; }
            String locality = locality(project);
            List<Candidate> selected = selectTeams(org, project, window, locality, teamList, teamMembers, plannedOccupancies, flexibleIds, planningContext);
            boolean individualAlternative = selected.isEmpty();
            if (individualAlternative) {
                selected = selectIndividuals(org, project, window, locality, employeeList, plannedOccupancies, flexibleIds, planningContext);
            }
            if (selected.isEmpty()) {
                unattended.add(unattendedNode(project, "Nenhuma equipe ou funcionário ativo está disponível sem conflito bloqueante.", List.of("Realocar recursos", "Incluir funcionários", "Revisar duração", "Revisar prazo")));
                continue;
            }
            int selectedPeople = selected.stream().flatMap(candidate -> candidate.members().stream()).collect(Collectors.toSet()).size();
            boolean capacityAlert = project.desiredPeople() != null && selectedPeople < project.desiredPeople();
            for (Candidate candidate : selected) {
                String status = capacityAlert ? "ALERT_CAPACITY" : candidate.individual() ? "ALERT_INDIVIDUAL_REVIEW" : "VIABLE";
                String itemExplanation = capacityAlert ? "Quantidade desejada não atendida; revisar duração ou complementar a equipe."
                        : candidate.individual() ? "Alternativa individual assistiva; a alocação de um funcionário não comprova sozinha a execução do projeto." : "Alocação coletiva selecionada pela heurística determinística.";
                for (Period period : candidate.periods()) {
                    items.add(itemNode(new ProposalItem(stableItemId("CREATE", project.id(), candidate.resourceType(), candidate.resourceId(), period), "CREATE", project.id(), project.identification(), candidate.resourceType(), candidate.resourceId(), candidate.identification(), period.start(), period.end(), false, status, itemExplanation, List.of())));
                }
                plannedOccupancies.add(new Occupancy(candidate.resourceType(), candidate.resourceId(), candidate.members(), candidate.periods()));
                planned++;
                addTransportItems(org, project, locality, candidate, items, planningContext);
            }
        }
        reconcileFlexibleAllocations(items, existing, projectList);
        ObjectNode payload = mapper.createObjectNode(); payload.put("strategy", "deadline-priority-feasible-intervals-v2"); payload.put("baseRevision", baseRevision); payload.put("explanation", "Heurística determinística lexicográfica: prazo, prioridade, antecipação, ociosidade e deslocamento; intervalos contínuos ou fracionados são avaliados sem alterar compromissos fixados."); payload.set("teamCompositionSnapshot", compositionSnapshot); payload.set("items", items); payload.set("unattendedProjects", unattended); payload.put("fullyViable", unattended.isEmpty() && items.findValuesAsText("status").stream().noneMatch(status -> status.equals("PENDING_TRANSPORT") || status.equals("ALERT_CAPACITY") || status.equals("ALERT_INDIVIDUAL_REVIEW"))); payload.put("plannedProjectAllocations", planned);
        return repo.saveProposal(org, repo.nextProposalVersion(org), baseRevision, payload.get("explanation").asText(), payload);
    }

    @Transactional
    public ProposalResponse updateProposal(UUID org, UUID id, ProposalUpdateRequest request) {
        repo.lockOrganization(org);
        ProposalResponse current = proposal(org, id);
        if (!"DRAFT".equals(current.status())) throw new OptimisticLockingFailureException("Only draft proposals can be edited");
        List<ProposalItem> normalized = validateProposalItems(current.payload(), request.items());
        return repo.updateProposal(org, id, new ProposalUpdateRequest(normalized, request.explanation()));
    }

    @Transactional
    public ProposalResponse approve(UUID org, UUID id, ProposalApprovalRequest request) {
        repo.lockOrganization(org);
        ProposalResponse proposal = proposal(org, id);
        if (!"DRAFT".equals(proposal.status())) throw new OptimisticLockingFailureException("Proposal is no longer draft");
        if (repo.currentRevision(org) != proposal.baseRevision()) throw new OptimisticLockingFailureException("Proposal is stale; generate a new proposal");
        ensureCompositionUnchanged(org, proposal.payload());
        List<ProposalItem> items = readItems(proposal.payload());
        Set<UUID> selected = request == null || request.itemIds() == null || request.itemIds().isEmpty() ? items.stream().map(ProposalItem::itemId).collect(Collectors.toSet()) : new HashSet<>(request.itemIds());
        List<ProposalItem> chosen = items.stream().filter(i -> selected.contains(i.itemId())).toList();
        if (chosen.size() != selected.size()) throw new IllegalArgumentException("Proposal selection contains unknown items");
        if (chosen.stream().anyMatch(i -> "PENDING_TRANSPORT".equals(i.status()))) throw new IllegalArgumentException("Pending transport must be defined before approval");
        if (chosen.stream().anyMatch(i -> "BLOCKING".equals(i.status()))) throw new IllegalArgumentException("Blocking proposal items cannot be approved");
        validateSelectedDependencies(items, chosen);

        List<ProposalItem> ordered = chosen.stream().sorted(Comparator.comparingInt(this::approvalOrder)).toList();
        for (ProposalItem item : ordered) {
            if (!"TRANSPORT".equals(item.operation())) continue;
            if (!"CONFIRMED_TRANSPORT".equals(item.status()) || item.durationDays() == null || item.origin() == null || item.destination() == null) throw new IllegalArgumentException("Transport duration and route must be defined before approval");
            repo.saveTransport(org, new TransportRequest(item.resourceType(), item.resourceId(), item.origin(), item.destination(), item.startDate(), item.durationDays()));
        }
        for (ProposalItem item : ordered) {
            if (!"CANCEL".equals(item.operation())) continue;
            repo.cancel(org, item.relatedId() == null ? item.itemId() : item.relatedId(), null);
        }
        for (ProposalItem item : ordered) {
            if (!"UPDATE".equals(item.operation())) continue;
            UUID allocationId = item.relatedId() == null ? item.itemId() : item.relatedId();
            AllocationRequest allocation = new AllocationRequest(item.projectId(), item.resourceType(), item.resourceId(), item.startDate(), item.endDate(), item.fixed());
            validateReferences(org, allocation); ensureNoUnresolved(conflictsExcluding(org, allocation, allocationId));
            repo.updateAllocation(org, allocationId, new AllocationUpdateRequest(allocation.projectId(), allocation.resourceType(), allocation.resourceId(), allocation.startDate(), allocation.endDate(), allocation.fixed(), null), null);
        }
        for (ProposalItem item : ordered) {
            if (!"CREATE".equals(item.operation())) continue;
            AllocationRequest allocation = new AllocationRequest(item.projectId(), item.resourceType(), item.resourceId(), item.startDate(), item.endDate(), item.fixed());
            validateReferences(org, allocation); ensureNoUnresolved(conflicts(org, allocation));
            repo.saveAllocation(org, allocation, snapshotMembers(org, allocation));
        }
        boolean completeSelection = items.stream().filter(this::actionable).allMatch(i -> selected.contains(i.itemId()));
        String proposalStatus = completeSelection ? "APPROVED" : "PARTIALLY_APPROVED";
        ObjectNode payload = proposal.payload() == null ? mapper.createObjectNode() : proposal.payload().deepCopy();
        payload.put("approvalComplete", completeSelection && payload.path("fullyViable").asBoolean(false));
        payload.set("approvedItemIds", mapper.valueToTree(chosen.stream().map(ProposalItem::itemId).toList()));
        payload.set("unapprovedItemIds", mapper.valueToTree(items.stream().filter(i -> actionable(i) && !selected.contains(i.itemId())).map(ProposalItem::itemId).toList()));
        repo.markProposal(org, id, proposalStatus, payload);
        repo.log(org, "APPROVE", "PROPOSAL", id, mapper.createObjectNode().put("selectedItems", chosen.size()));
        return proposal(org, id);
    }

    @Transactional
    public ProposalResponse reject(UUID org, UUID id) { repo.lockOrganization(org); proposal(org, id); repo.markProposal(org, id, "REJECTED"); return proposal(org, id); }
    @Transactional
    public ProposalResponse discard(UUID org, UUID id) { repo.lockOrganization(org); proposal(org, id); repo.markProposal(org, id, "DISCARDED"); return proposal(org, id); }

    private List<ConflictResponse> conflictsExcluding(UUID org, AllocationRequest r, UUID excluded) {
        return conflictsExcluding(org, r, excluded == null ? Set.of() : Set.of(excluded));
    }

    private List<ConflictResponse> conflictsExcluding(UUID org, AllocationRequest r, Collection<UUID> excluded) {
        return conflictsExcluding(org, r, excluded, null);
    }

    private List<ConflictResponse> conflictsExcluding(UUID org, AllocationRequest r, Collection<UUID> excluded, PlanningContext context) {
        String type = normalizeType(r.resourceType()); validateResource(type); List<ConflictResponse> result = new ArrayList<>();
        for (AllocationResponse a : repo.allocations(org, null, type, r.resourceId(), r.startDate(), r.endDate())) {
            if (!excluded.contains(a.id()) && !"CANCELLED".equals(a.status()) && overlaps(a.startDate(), a.endDate(), r.startDate(), r.endDate())) result.add(conflict("OVERLAPPING_ALLOCATION", "BLOCKING", type, r.resourceId(), r.startDate(), r.endDate(), "O recurso já possui uma alocação sobreposta.", "Escolha outro recurso ou período.", List.of(a.id())));
        }
        for (TransportResponse t : repo.transports(org)) {
            if (!type.equals(t.resourceType()) || !r.resourceId().equals(t.resourceId()) || "CANCELLED".equals(t.status())) continue;
            LocalDate end = t.arrivalDate() == null ? t.startDate() : t.arrivalDate();
            if (t.arrivalDate() == null && !r.endDate().isBefore(t.startDate())) result.add(conflict("TRANSPORT_PENDING", "PLANNING_PENDING", type, r.resourceId(), t.startDate(), r.endDate(), "Há deslocamento sem duração definida.", "Informe a duração e confirme o transporte.", List.of()));
            else if (overlaps(t.startDate(), end, r.startDate(), r.endDate())) result.add(conflict("ALLOCATION_DURING_TRANSPORT", "BLOCKING", type, r.resourceId(), r.startDate(), r.endDate(), "A alocação coincide com o deslocamento ou a chegada do recurso.", "Antecipe ou adie a alocação.", List.of()));
        }
        if (projects != null && teams != null && "EMPLOYEE".equals(type)) result.addAll(employeeConflicts(org, r, excluded, context));
        if (projects != null && teams != null && "TEAM".equals(type)) result.addAll(teamConflicts(org, r, excluded, context));
        return distinctConflicts(result);
    }

    private List<ConflictResponse> employeeConflicts(UUID org, AllocationRequest r, Collection<UUID> excluded, PlanningContext context) {
        List<ConflictResponse> result = new ArrayList<>(); RemoteEmployee employee = employee(org, r.resourceId(), context);
        if (!employee.active()) result.add(conflict("INACTIVE_RESOURCE", "BLOCKING", "EMPLOYEE", employee.id(), r.startDate(), r.endDate(), "O funcionário está inativo.", "Ative o funcionário ou selecione outro recurso.", List.of()));
        for (RemoteUnavailability u : unavailability(org, employee.id(), context)) if (overlaps(u.startDate(), u.endDate(), r.startDate(), r.endDate())) result.add(conflict("EMPLOYEE_UNAVAILABLE", "BLOCKING", "EMPLOYEE", employee.id(), u.startDate(), u.endDate(), "O funcionário possui indisponibilidade cadastrada.", "Escolha outro período ou funcionário.", List.of()));
        for (RemoteMembership membership : teamsForEmployee(org, employee.id(), context)) {
            for (AllocationResponse a : repo.allocations(org, null, "TEAM", membership.teamId(), r.startDate(), r.endDate())) if (!"CANCELLED".equals(a.status()) && !excluded.contains(a.id()) && overlaps(a.startDate(), a.endDate(), r.startDate(), r.endDate()) && effectiveMembers(org, a).contains(employee.id())) result.add(conflict("MULTIPLE_TEAM_COMMITMENT", "BLOCKING", "EMPLOYEE", employee.id(), r.startDate(), r.endDate(), "O funcionário está comprometido por outra equipe no mesmo período.", "Realocar o funcionário ou ajustar as datas.", List.of(a.id())));
        }
        return result;
    }

    private List<ConflictResponse> teamConflicts(UUID org, AllocationRequest r, Collection<UUID> excluded, PlanningContext context) {
        List<ConflictResponse> result = new ArrayList<>(); RemoteTeam team = team(org, r.resourceId(), context);
        if (!team.active()) result.add(conflict("INACTIVE_RESOURCE", "BLOCKING", "TEAM", team.id(), r.startDate(), r.endDate(), "A equipe está inativa.", "Ative a equipe ou selecione outra.", List.of()));
        List<RemoteMembership> memberships = employeesForTeam(org, team.id(), context); Set<UUID> seen = new HashSet<>();
        for (RemoteMembership membership : memberships) if (seen.add(membership.employeeId())) {
            RemoteEmployee employee = employee(org, membership.employeeId(), context);
            if (!employee.active()) result.add(conflict("INACTIVE_RESOURCE", "BLOCKING", "EMPLOYEE", employee.id(), r.startDate(), r.endDate(), "A equipe contém funcionário inativo.", "Atualize a composição ou use outra equipe.", List.of()));
            for (RemoteUnavailability u : unavailability(org, employee.id(), context)) if (overlaps(u.startDate(), u.endDate(), r.startDate(), r.endDate())) result.add(conflict("EMPLOYEE_UNAVAILABLE", "BLOCKING", "EMPLOYEE", employee.id(), u.startDate(), u.endDate(), "Um integrante possui indisponibilidade cadastrada.", "Exclua temporariamente o integrante ou ajuste o período.", List.of()));
            for (TransportResponse transport : requireTeamsTransports(org, employee.id())) {
                LocalDate end = transport.arrivalDate() == null ? transport.startDate() : transport.arrivalDate();
                if (transport.arrivalDate() == null && !r.endDate().isBefore(transport.startDate())) result.add(conflict("TRANSPORT_PENDING", "PLANNING_PENDING", "EMPLOYEE", employee.id(), transport.startDate(), r.endDate(), "Um integrante possui deslocamento sem duração definida.", "Informe a duração e confirme o transporte.", List.of()));
                else if (overlaps(transport.startDate(), end, r.startDate(), r.endDate())) result.add(conflict("ALLOCATION_DURING_TRANSPORT", "BLOCKING", "EMPLOYEE", employee.id(), r.startDate(), r.endDate(), "Um integrante está em deslocamento ou chegada durante a alocação.", "Antecipe ou adie a alocação.", List.of()));
            }
            for (RemoteMembership other : teamsForEmployee(org, employee.id(), context)) for (AllocationResponse a : repo.allocations(org, null, "TEAM", other.teamId(), r.startDate(), r.endDate())) if (!excluded.contains(a.id()) && !"CANCELLED".equals(a.status()) && !a.resourceId().equals(team.id()) && overlaps(a.startDate(), a.endDate(), r.startDate(), r.endDate()) && effectiveMembers(org, a).contains(employee.id())) result.add(conflict("MULTIPLE_TEAM_COMMITMENT", "BLOCKING", "EMPLOYEE", employee.id(), r.startDate(), r.endDate(), "Um integrante está comprometido por outra equipe.", "Realocar o integrante ou ajustar as datas.", List.of(a.id())));
        }
        return result;
    }

    private List<Candidate> selectTeams(UUID org, RemoteProject project, PlanningWindow window, String locality, List<RemoteTeam> candidates, Map<UUID, Set<UUID>> teamMembers, List<Occupancy> occupancies, Collection<UUID> excluded, PlanningContext context) {
        int desired = project.desiredPeople() == null ? 0 : project.desiredPeople(); List<Candidate> selected = new ArrayList<>(); Set<UUID> employeeIds = new HashSet<>();
        for (RemoteTeam team : candidates) {
            if (!selected.isEmpty() && desired == 0) break;
            Set<UUID> members = teamMembers.getOrDefault(team.id(), Set.of()); Set<UUID> newMembers = members.stream().filter(employeeIds::add).collect(Collectors.toSet());
            List<Period> periods = feasiblePeriods(org, project, window, "TEAM", team.id(), members, occupancies, excluded, context);
            if (members.isEmpty() || newMembers.isEmpty() || periods.isEmpty()) continue;
            selected.add(new Candidate("TEAM", team.id(), team.identification(), members, periods, false));
            if (desired > 0 && employeeIds.size() >= desired) break;
        }
        return selected;
    }

    private List<Candidate> selectIndividuals(UUID org, RemoteProject project, PlanningWindow window, String locality, List<RemoteEmployee> candidates, List<Occupancy> occupancies, Collection<UUID> excluded, PlanningContext context) {
        int desired = project.desiredPeople() == null ? 1 : project.desiredPeople(); List<Candidate> selected = new ArrayList<>();
        for (RemoteEmployee employee : candidates) {
            Set<UUID> members = Set.of(employee.id()); List<Period> periods = feasiblePeriods(org, project, window, "EMPLOYEE", employee.id(), members, occupancies, excluded, context);
            if (periods.isEmpty()) continue;
            selected.add(new Candidate("EMPLOYEE", employee.id(), employee.identification(), members, periods, true));
            if (selected.size() >= desired) break;
        }
        return selected;
    }

    private List<Period> feasiblePeriods(UUID org, RemoteProject project, PlanningWindow window, String resourceType, UUID resourceId, Set<UUID> members, List<Occupancy> occupancies, Collection<UUID> excluded, PlanningContext context) {
        List<LocalDate> available = new ArrayList<>();
        for (LocalDate day = window.start(); !day.isAfter(window.end()); day = day.plusDays(1)) {
            LocalDate candidateDay = day;
            AllocationRequest request = new AllocationRequest(project.id(), resourceType, resourceId, day, day, false);
            boolean blocked = conflictsExcluding(org, request, excluded, context).stream().anyMatch(c -> "BLOCKING".equals(c.severity()) || "PLANNING_PENDING".equals(c.severity())) || occupancies.stream().anyMatch(o -> o.overlaps(resourceType, resourceId, members, candidateDay));
            if (!blocked) available.add(day);
        }
        if (project.continuousExecution()) {
            for (int i = 0; i + window.duration() <= available.size(); i++) {
                LocalDate first = available.get(i), last = first.plusDays(window.duration() - 1);
                if (last.equals(available.get(i + window.duration() - 1))) {
                    return List.of(new Period(first, last));
                }
            }
            return List.of();
        }
        if (available.size() < window.duration()) return List.of();
        List<Period> result = new ArrayList<>(); LocalDate start = null, previous = null; int count = 0;
        for (LocalDate day : available.subList(0, window.duration())) {
            if (count == 0) { start = day; previous = day; count = 1; continue; }
            if (!day.equals(previous.plusDays(1))) { result.add(new Period(start, previous)); start = day; }
            previous = day; count++;
        }
        if (count > 0) result.add(new Period(start, previous));
        return result;
    }

    private void addTransportItems(UUID org, RemoteProject project, String locality, Candidate candidate, ArrayNode items, PlanningContext context) {
        if (locality == null || candidate.periods().isEmpty()) return;
        String origin = candidate.individual() ? employee(org, candidate.resourceId(), context).initialLocation() : team(org, candidate.resourceId(), context).initialLocation();
        if (origin == null || origin.isBlank()) origin = requireTeams().organizationLocation(org).baseLocation();
        if (origin != null && !origin.equalsIgnoreCase(locality)) {
            for (Period period : candidate.periods()) {
                Period transportPeriod = new Period(period.start().minusDays(1), period.start().minusDays(1));
                items.add(itemNode(new ProposalItem(stableItemId("TRANSPORT", project.id(), candidate.resourceType(), candidate.resourceId(), transportPeriod), "TRANSPORT", project.id(), project.identification(), candidate.resourceType(), candidate.resourceId(), candidate.identification(), transportPeriod.start(), transportPeriod.end(), false, "PENDING_TRANSPORT", "Origem " + origin + " e destino " + locality + "; duração deve ser informada.", List.of(), null, null, null, origin, locality)));
            }
        }
    }

    private void reconcileFlexibleAllocations(ArrayNode items, List<AllocationResponse> existing, List<RemoteProject> projects) {
        List<AllocationResponse> flexible = existing.stream().filter(a -> !a.fixed()).toList();
        List<ProposalItem> generated = mapper.convertValue(items, mapper.getTypeFactory().constructCollectionType(List.class, ProposalItem.class));
        Set<UUID> matched = new HashSet<>();
        Set<UUID> projectsWithReplacement = generated.stream().filter(i -> "CREATE".equals(i.operation())).map(ProposalItem::projectId).collect(Collectors.toSet());
        ArrayNode reconciled = mapper.createArrayNode();
        for (ProposalItem item : generated) {
            if ("CREATE".equals(item.operation())) {
                AllocationResponse match = flexible.stream().filter(a -> !matched.contains(a.id()) && sameAllocation(a, item)).findFirst().orElse(null);
                if (match != null) {
                    matched.add(match.id());
                    reconciled.add(itemNode(new ProposalItem(match.id(), "RETAIN", match.projectId(), item.projectIdentification(), match.resourceType(), match.resourceId(), item.resourceIdentification(), match.startDate(), match.endDate(), false, "FLEXIBLE", "Compromisso flexível mantido no replanejamento.", List.of(), match.id(), null, null, null, null)));
                    continue;
                }
            }
            reconciled.add(itemNode(item));
        }
        for (AllocationResponse allocation : flexible) {
            if (matched.contains(allocation.id())) continue;
            if (projectsWithReplacement.contains(allocation.projectId())) {
                reconciled.add(itemNode(new ProposalItem(allocation.id(), "CANCEL", allocation.projectId(), allocation.projectId().toString(), allocation.resourceType(), allocation.resourceId(), allocation.resourceId().toString(), allocation.startDate(), allocation.endDate(), false, "REPLAN_REQUIRED", "Compromisso flexível será cancelado porque o replanejamento propõe outro recurso ou período.", List.of(), allocation.id(), null, null, null, null)));
            } else {
                reconciled.add(itemNode(new ProposalItem(allocation.id(), "RETAIN", allocation.projectId(), allocation.projectId().toString(), allocation.resourceType(), allocation.resourceId(), allocation.resourceId().toString(), allocation.startDate(), allocation.endDate(), false, "FLEXIBLE", "Compromisso flexível preservado porque não foi encontrada substituição viável.", List.of(), allocation.id(), null, null, null, null)));
            }
        }
        items.removeAll(); items.addAll(reconciled);
    }

    private boolean sameAllocation(AllocationResponse allocation, ProposalItem item) {
        return allocation.projectId().equals(item.projectId()) && allocation.resourceType().equals(item.resourceType()) && allocation.resourceId().equals(item.resourceId())
                && allocation.startDate().equals(item.startDate()) && allocation.endDate().equals(item.endDate());
    }

    private void validateReferences(UUID org, AllocationRequest r) { requireProjects().get(org, r.projectId()); validateResourceReference(org, r.resourceType(), r.resourceId()); }
    private Set<UUID> snapshotMembers(UUID org, AllocationRequest r) {
        if ("EMPLOYEE".equals(r.resourceType())) return Set.of(r.resourceId());
        return requireTeams().employeesForTeam(org, r.resourceId()).stream().map(RemoteMembership::employeeId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }
    private void ensureCompositionUnchanged(UUID org, JsonNode payload) {
        JsonNode snapshot = payload.path("teamCompositionSnapshot");
        if (!snapshot.isObject()) return;
        Iterator<String> names = snapshot.fieldNames();
        while (names.hasNext()) {
            UUID teamId = UUID.fromString(names.next());
            List<String> current = requireTeams().employeesForTeam(org, teamId).stream().map(RemoteMembership::employeeId).map(UUID::toString).sorted().toList();
            List<String> generated = mapper.convertValue(snapshot.path(teamId.toString()), mapper.getTypeFactory().constructCollectionType(List.class, String.class));
            if (!current.equals(generated)) throw new OptimisticLockingFailureException("Proposal is stale; team composition changed");
        }
    }
    private Set<UUID> effectiveMembers(UUID org, AllocationResponse allocation) {
        Set<UUID> members = repo.allocationMemberIds(org, allocation.id());
        if (members.isEmpty() && "TEAM".equals(allocation.resourceType())) {
            try { members = requireTeams().employeesForTeam(org, allocation.resourceId()).stream().map(RemoteMembership::employeeId)
                    .collect(Collectors.toCollection(LinkedHashSet::new)); }
            catch (RemoteReferenceNotFoundException ignored) { return Set.of(); }
        }
        for (AllocationExceptionResponse exception : repo.exceptions(org, allocation.id())) {
            if (overlaps(exception.startDate(), exception.endDate(), allocation.startDate(), allocation.endDate())) members.remove(exception.employeeId());
        }
        return members;
    }
    private List<TransportResponse> requireTeamsTransports(UUID org, UUID employeeId) {
        return repo.transports(org).stream().filter(t -> "EMPLOYEE".equals(t.resourceType()) && employeeId.equals(t.resourceId()) && !"CANCELLED".equals(t.status())).toList();
    }
    private RemoteEmployee employee(UUID org, UUID id, PlanningContext context) {
        if (context == null) return requireTeams().getEmployee(org, id);
        RemoteEmployee employee = context.employeesById().get(id);
        return employee == null ? requireTeams().getEmployee(org, id) : employee;
    }
    private RemoteTeam team(UUID org, UUID id, PlanningContext context) {
        if (context == null) return requireTeams().getTeam(org, id);
        RemoteTeam team = context.teamsById().get(id);
        return team == null ? requireTeams().getTeam(org, id) : team;
    }
    private List<RemoteMembership> employeesForTeam(UUID org, UUID id, PlanningContext context) {
        return context == null ? requireTeams().employeesForTeam(org, id) : context.membershipsByTeam().getOrDefault(id, List.of());
    }
    private List<RemoteMembership> teamsForEmployee(UUID org, UUID id, PlanningContext context) {
        return context == null ? requireTeams().teamsForEmployee(org, id) : context.membershipsByEmployee().getOrDefault(id, List.of());
    }
    private List<RemoteUnavailability> unavailability(UUID org, UUID id, PlanningContext context) {
        return context == null ? requireTeams().unavailability(org, id) : context.unavailabilityByEmployee().getOrDefault(id, List.of());
    }
    private void validateResourceReference(UUID org, String type, UUID id) { if ("TEAM".equals(normalizeType(type))) { if (!requireTeams().getTeam(org, id).active()) throw new IllegalArgumentException("Inactive team cannot be allocated"); } else { if (!requireTeams().getEmployee(org, id).active()) throw new IllegalArgumentException("Inactive employee cannot be allocated"); } }
    private void ensureNoBlocking(List<ConflictResponse> conflicts) { if (conflicts.stream().anyMatch(c -> "BLOCKING".equals(c.severity()))) throw new IllegalArgumentException(conflicts.stream().filter(c -> "BLOCKING".equals(c.severity())).map(ConflictResponse::description).distinct().collect(Collectors.joining(" "))); }
    private void ensureNoUnresolved(List<ConflictResponse> conflicts) {
        if (conflicts.stream().anyMatch(c -> "BLOCKING".equals(c.severity()) || "PLANNING_PENDING".equals(c.severity())))
            throw new IllegalArgumentException(conflicts.stream().filter(c -> "BLOCKING".equals(c.severity()) || "PLANNING_PENDING".equals(c.severity())).map(ConflictResponse::description).distinct().collect(Collectors.joining(" ")));
    }
    private boolean actionable(ProposalItem item) { return Set.of("CREATE", "TRANSPORT", "CANCEL", "UPDATE").contains(item.operation()); }
    private int approvalOrder(ProposalItem item) { return switch (item.operation()) { case "TRANSPORT" -> 0; case "CANCEL" -> 1; case "UPDATE" -> 2; case "CREATE" -> 3; default -> 4; }; }
    private void validateSelectedDependencies(List<ProposalItem> items, List<ProposalItem> chosen) {
        Set<UUID> selectedIds = chosen.stream().map(ProposalItem::itemId).collect(Collectors.toSet());
        for (ProposalItem allocation : chosen.stream().filter(i -> "CREATE".equals(i.operation()) || "UPDATE".equals(i.operation())).toList()) {
            List<ProposalItem> dependencies = items.stream().filter(i -> "TRANSPORT".equals(i.operation()) && dependencyKey(i).equals(dependencyKey(allocation))).toList();
            if (dependencies.stream().anyMatch(i -> !selectedIds.contains(i.itemId()) || !"CONFIRMED_TRANSPORT".equals(i.status())))
                throw new IllegalArgumentException("A aprovação desta alocação exige a seleção de todos os transportes confirmados relacionados");
        }
    }
    private List<ProposalItem> validateProposalItems(JsonNode currentPayload, List<ProposalItem> requested) {
        if (requested == null) throw new IllegalArgumentException("Proposal items are required");
        Set<UUID> ids = new HashSet<>(); List<ProposalItem> normalized = new ArrayList<>();
        for (ProposalItem item : requested) {
            if (item.itemId() == null || !ids.add(item.itemId())) throw new IllegalArgumentException("Proposal item IDs must be unique");
            if (item.operation() == null || !Set.of("CREATE", "TRANSPORT", "RETAIN", "CANCEL", "UPDATE").contains(item.operation())) throw new IllegalArgumentException("Unsupported proposal operation");
            if (item.startDate() == null || item.endDate() == null || item.endDate().isBefore(item.startDate())) throw new IllegalArgumentException("Proposal item dates are invalid");
            if (item.fixed() && !"RETAIN".equals(item.operation())) throw new IllegalArgumentException("Fixed commitments can only be retained");
            if ("TRANSPORT".equals(item.operation())) {
                if (item.durationDays() != null && item.durationDays() < 1) throw new IllegalArgumentException("Transport duration must be positive");
                String status = item.durationDays() == null ? "PENDING_TRANSPORT" : "CONFIRMED_TRANSPORT";
                LocalDate arrival = item.durationDays() == null ? null : item.startDate().plusDays(item.durationDays());
                normalized.add(new ProposalItem(item.itemId(), item.operation(), item.projectId(), item.projectIdentification(), item.resourceType(), item.resourceId(), item.resourceIdentification(), item.startDate(), item.endDate(), item.fixed(), status, item.explanation(), item.conflictIds(), item.relatedId(), item.durationDays(), arrival, item.origin(), item.destination()));
            } else normalized.add(item);
        }
        ensureFixedItemsUnchanged(currentPayload, normalized);
        return normalized;
    }
    private void ensureFixedItemsUnchanged(JsonNode currentPayload, List<ProposalItem> requested) {
        List<ProposalItem> current = readItems(currentPayload);
        for (ProposalItem fixed : current.stream().filter(ProposalItem::fixed).toList()) {
            if (requested.stream().noneMatch(item -> item.itemId().equals(fixed.itemId()) && item.fixed() && "RETAIN".equals(item.operation()) && Objects.equals(item.startDate(), fixed.startDate()) && Objects.equals(item.endDate(), fixed.endDate()) && Objects.equals(item.resourceId(), fixed.resourceId())))
                throw new IllegalArgumentException("Fixed commitments must be preserved");
        }
    }
    private AllocationRequest normalize(AllocationRequest r) { return new AllocationRequest(r.projectId(), normalizeType(r.resourceType()), r.resourceId(), r.startDate(), r.endDate(), r.fixed()); }
    private String normalizeType(String type) { return type == null ? null : type.trim().toUpperCase(); }
    private void validateResource(String type) { if (!("TEAM".equals(normalizeType(type)) || "EMPLOYEE".equals(normalizeType(type)))) throw new IllegalArgumentException("resourceType must be TEAM or EMPLOYEE"); }
    private void validateDates(LocalDate start, LocalDate end) { if (start == null || end == null || end.isBefore(start)) throw new IllegalArgumentException("endDate must be on or after startDate"); }
    private boolean overlaps(LocalDate aStart, LocalDate aEnd, LocalDate bStart, LocalDate bEnd) { return !aEnd.isBefore(bStart) && !bEnd.isBefore(aStart); }
    private ConflictResponse conflict(String type, String severity, String resourceType, UUID resourceId, LocalDate start, LocalDate end, String description, String alternative, List<UUID> ids) { return new ConflictResponse(type, severity, resourceType, resourceId, start, end, description, alternative, ids); }
    private List<ConflictResponse> distinctConflicts(List<ConflictResponse> values) { return values.stream().collect(Collectors.toMap(c -> c.type()+c.resourceType()+c.resourceId()+c.startDate()+c.endDate()+c.description(), Function.identity(), (a,b)->a, LinkedHashMap::new)).values().stream().toList(); }
    private String cDescription(List<ConflictResponse> conflicts, UUID id) { return conflicts.stream().filter(c -> c.commitmentIds().contains(id)).map(ConflictResponse::description).findFirst().orElse("Compromisso"); }
    private void requireClients() { if (projects == null || teams == null) throw new IllegalStateException("Planning remote clients are not configured"); }
    private ProjectClient requireProjects() { requireClients(); return projects; }
    private TeamClient requireTeams() { requireClients(); return teams; }

    private Comparator<RemoteProject> projectComparator() {
        // RN-DEC-16 is lexicographic: protect the earliest deadlines before
        // using priority as a tie-breaker. Sorting by priority first can make
        // a high-priority project consume the only resource needed by an
        // earlier deadline, so it is not considered an optimization strategy.
        return Comparator.comparing((RemoteProject p) -> p.plannedEndDate() == null ? LocalDate.MAX : p.plannedEndDate())
                .thenComparing(Comparator.comparingInt((RemoteProject p) -> priority(p.priority())).reversed())
                .thenComparing(p -> margin(p) == null ? Integer.MAX_VALUE : margin(p))
                .thenComparing(RemoteProject::identification).thenComparing(RemoteProject::id);
    }
    private int priority(String value) { return switch (value == null ? "NORMAL" : value.toUpperCase()) { case "CRITICAL" -> 4; case "HIGH" -> 3; case "LOW" -> 1; default -> 2; }; }
    private Integer margin(RemoteProject p) { if (p.plannedStartDate() == null || p.plannedEndDate() == null || p.estimatedDurationDays() == null) return null; return (int)(p.plannedEndDate().toEpochDay() - p.plannedStartDate().toEpochDay() + 1 - p.estimatedDurationDays()); }
    private PlanningWindow planningWindow(RemoteProject p) { if (p.plannedStartDate() == null || p.plannedEndDate() == null || p.plannedEndDate().isBefore(p.plannedStartDate())) return null; int duration = p.estimatedDurationDays() == null ? (int)(p.plannedEndDate().toEpochDay() - p.plannedStartDate().toEpochDay() + 1) : p.estimatedDurationDays(); if (duration < 1 || duration > p.plannedEndDate().toEpochDay() - p.plannedStartDate().toEpochDay() + 1) return null; return new PlanningWindow(p.plannedStartDate(), p.plannedEndDate(), duration); }
    private String locality(RemoteProject p) { return p.localities() == null || p.localities().isEmpty() ? null : p.localities().get(0).identification(); }
    private String explanation(List<ConflictResponse> conflicts, RemoteProject project) { return conflicts.isEmpty() ? "Alocação selecionada pela heurística; quantidade desejada não implica produtividade automática." : conflicts.stream().map(ConflictResponse::description).distinct().collect(Collectors.joining(" ")); }
    private ObjectNode unattendedNode(RemoteProject p, String reason, List<String> alternatives) { ObjectNode n=mapper.createObjectNode(); n.put("projectId", p.id().toString()); n.put("projectIdentification", p.identification()); n.put("reason", reason); ArrayNode a=mapper.createArrayNode(); alternatives.forEach(a::add); n.set("alternatives", a); return n; }
    private ObjectNode itemNode(ProposalItem item) { return mapper.valueToTree(item); }
    private UUID stableItemId(String operation, UUID projectId, String resourceType, UUID resourceId, Period period) {
        return UUID.nameUUIDFromBytes((operation + ":" + projectId + ":" + resourceType + ":" + resourceId + ":" + period.start() + ":" + period.end()).getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
    private String dependencyKey(ProposalItem item) { return item.projectId() + ":" + item.resourceType() + ":" + item.resourceId(); }
    private List<ProposalItem> readItems(JsonNode payload) { JsonNode items=payload.path("items"); if (!items.isArray()) return List.of(); return mapper.convertValue(items, mapper.getTypeFactory().constructCollectionType(List.class, ProposalItem.class)); }
    private record Period(LocalDate start, LocalDate end) {}
    private record PlanningWindow(LocalDate start, LocalDate end, int duration) {}
    private record Candidate(String resourceType, UUID resourceId, String identification, Set<UUID> members, List<Period> periods, boolean individual) {}
    private record PlanningContext(Map<UUID, RemoteTeam> teamsById, Map<UUID, RemoteEmployee> employeesById,
                                   Map<UUID, List<RemoteMembership>> membershipsByTeam,
                                   Map<UUID, List<RemoteMembership>> membershipsByEmployee,
                                   Map<UUID, List<RemoteUnavailability>> unavailabilityByEmployee) {}
    private record Occupancy(String resourceType, UUID resourceId, Set<UUID> members, List<Period> periods) {
        private boolean overlaps(String type, UUID id, Set<UUID> candidateMembers, LocalDate day) {
            return (resourceType.equals(type) && resourceId.equals(id) || !Collections.disjoint(members, candidateMembers))
                    && periods.stream().anyMatch(period -> !day.isBefore(period.start()) && !day.isAfter(period.end()));
        }
    }
}
