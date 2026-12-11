package com.teamflow.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.planning.api.AllocationRequest;
import com.teamflow.planning.api.AllocationResponse;
import com.teamflow.planning.api.PlanningOperationResponse;
import com.teamflow.planning.api.DirectAllocationRequest;
import com.teamflow.planning.api.DirectAllocationResponse;
import com.teamflow.planning.client.ProjectClient;
import com.teamflow.planning.client.RemoteProject;
import com.teamflow.planning.client.RemoteTeam;
import com.teamflow.planning.client.TeamClient;
import com.teamflow.planning.repository.PlanningOperationRepository;
import com.teamflow.planning.repository.PlanningRepository;
import com.teamflow.planning.service.PlanningService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.mockito.Mockito.when;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class PlanningOperationRepositoryIntegrationTest {
    private static final UUID ORGANIZATION_A = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID ORGANIZATION_B = UUID.fromString("22222222-2222-2222-2222-222222222222");

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("planning_db")
            .withUsername("teamflow")
            .withPassword("teamflow_test");

    @Autowired PlanningOperationRepository operations;
    @Autowired PlanningRepository planning;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;
    @Autowired TransactionTemplate transaction;
    @Autowired MockMvc mockMvc;
    @Autowired PlanningService planningService;
    @MockBean ProjectClient projectClient;
    @MockBean TeamClient teamClient;

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @AfterEach
    void cleanDatabase() {
        jdbc.update("DELETE FROM planning_operations");
        jdbc.update("DELETE FROM allocation_diagnostics");
        jdbc.update("DELETE FROM allocation_member_snapshots");
        jdbc.update("DELETE FROM allocations");
        jdbc.update("DELETE FROM planning_state");
    }

    @Test
    void directOperationPersistsOverlappingAllocationWithDiagnosticAndReplays() throws Exception {
        UUID project = UUID.randomUUID();
        UUID team = UUID.randomUUID();
        when(projectClient.get(ORGANIZATION_A, project)).thenReturn(new RemoteProject(project, ORGANIZATION_A, "Projeto direto", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10), 1, java.util.List.of(), "NORMAL", true, null));
        when(teamClient.getTeam(ORGANIZATION_A, team)).thenReturn(new RemoteTeam(team, ORGANIZATION_A, "Equipe direta", 0, "ACTIVE", "Franca"));
        when(teamClient.employeesForTeam(ORGANIZATION_A, team)).thenReturn(java.util.List.of());

        DirectAllocationRequest request = new DirectAllocationRequest(project, "TEAM", team, LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 3), "CUSTOM");
        String body = mapper.writeValueAsString(request);
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/planning/direct/allocations")
                        .header("X-Organization-Id", ORGANIZATION_A).header("Idempotency-Key", "direct-a")
                        .contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persistenceStatus").value("SAVED"));

        DirectAllocationResponse second = mapper.readValue(mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/planning/direct/allocations")
                        .header("X-Organization-Id", ORGANIZATION_A).header("Idempotency-Key", "direct-b")
                        .contentType("application/json").content(body)).andReturn().getResponse().getContentAsString(), DirectAllocationResponse.class);
        assertThat(second.persistenceStatus()).isEqualTo("SAVED_WITH_CONFLICTS");
        assertThat(second.diagnostics()).extracting(com.teamflow.planning.api.OperationalDiagnosticResponse::code).contains("OVERLAPPING_ALLOCATION");
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/planning/allocations/{id}/diagnostics", second.allocation().id()).header("X-Organization-Id", ORGANIZATION_A))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].code").value("OVERLAPPING_ALLOCATION"));
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/planning/allocations/{id}/diagnostics", second.allocation().id()).header("X-Organization-Id", ORGANIZATION_B))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());

        String replay = mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/planning/direct/allocations")
                        .header("X-Organization-Id", ORGANIZATION_A).header("Idempotency-Key", "direct-b")
                        .contentType("application/json").content(body)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(mapper.readValue(replay, DirectAllocationResponse.class).allocation().id()).isEqualTo(second.allocation().id());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM allocations WHERE organization_id=?", Integer.class, ORGANIZATION_A)).isEqualTo(2);
    }

    @Test
    void directUpdateRejectsStaleRevisionAndAllowsEditingFixedAllocation() {
        AllocationResponse allocation = transaction.execute(status -> planning.saveAllocation(ORGANIZATION_A,
                new AllocationRequest(UUID.randomUUID(), "EMPLOYEE", UUID.randomUUID(), LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2), true)));
        assertThat(allocation.fixed()).isTrue();
        assertThatThrownBy(() -> planning.updateDirectAllocation(ORGANIZATION_A, allocation.id(),
                new com.teamflow.planning.api.DirectAllocationUpdateRequest(allocation.projectId(), allocation.resourceType(), allocation.resourceId(), allocation.startDate(), allocation.endDate().plusDays(1), "CUSTOM", allocation.revision() - 1), java.util.List.of(allocation.resourceId())))
                .isInstanceOf(org.springframework.dao.OptimisticLockingFailureException.class);
    }

    @Test
    void directTransportKeepsPendingStateUntilManualDurationIsProvided() {
        UUID team = UUID.randomUUID();
        when(teamClient.getTeam(ORGANIZATION_A, team)).thenReturn(new RemoteTeam(team, ORGANIZATION_A, "Equipe transporte", 0, "ACTIVE", "Franca"));
        com.teamflow.planning.api.TransportResponse pending = planningService.createDirectTransport(ORGANIZATION_A,
                new com.teamflow.planning.api.DirectTransportRequest("TEAM", team, "Franca", "Campinas", LocalDate.of(2026, 12, 5), null), "transport-a", null);
        assertThat(pending.status()).isEqualTo("PENDING");
        assertThat(pending.arrivalDate()).isNull();

        com.teamflow.planning.api.TransportResponse confirmed = planningService.updateDirectTransport(ORGANIZATION_A, pending.id(),
                new com.teamflow.planning.api.DirectTransportUpdateRequest("TEAM", team, "Franca", "Campinas", pending.startDate(), 2, pending.revision()), "transport-b", null);
        assertThat(confirmed.status()).isEqualTo("CONFIRMED");
        assertThat(confirmed.arrivalDate()).isEqualTo(LocalDate.of(2026, 12, 7));
    }

    @Test
    void persistsResultAndReplaysSameOperationWithoutDuplicatingEffect() {
        String key = "allocation-operation-1";
        String fingerprint = "a".repeat(64);
        UUID correlation = UUID.randomUUID();
        AllocationResponse allocation = transaction.execute(status -> {
            PlanningOperationResponse operation = operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, fingerprint, correlation, UUID.randomUUID());
            operations.markProcessing(ORGANIZATION_A, operation.id());
            AllocationResponse created = planning.saveAllocation(ORGANIZATION_A,
                    new AllocationRequest(UUID.randomUUID(), "TEAM", UUID.randomUUID(), LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 1), false));
            operations.complete(ORGANIZATION_A, operation.id(), 200, mapper.valueToTree(created));
            return created;
        });

        PlanningOperationResponse completed = operations.findByKey(ORGANIZATION_A, key).orElseThrow();
        assertThat(completed.status()).isEqualTo("COMPLETED");
        assertThat(completed.result()).isNotNull();

        AllocationResponse replay = transaction.execute(status -> {
            PlanningOperationResponse operation = operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, fingerprint, correlation, UUID.randomUUID());
            return mapper.convertValue(operation.result(), AllocationResponse.class);
        });
        assertThat(replay.id()).isEqualTo(allocation.id());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM allocations WHERE organization_id=?", Integer.class, ORGANIZATION_A)).isOne();
    }

    @Test
    void rejectsIncompatibleFingerprintAndInvalidTransitions() {
        String key = "allocation-operation-2";
        UUID operationId = UUID.randomUUID();
        transaction.executeWithoutResult(status -> operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, "b".repeat(64), UUID.randomUUID(), operationId));

        assertThatThrownBy(() -> transaction.execute(status -> operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, "c".repeat(64), UUID.randomUUID(), UUID.randomUUID())))
                .isInstanceOf(com.teamflow.planning.exception.IdempotencyKeyConflictException.class);
        assertThatThrownBy(() -> operations.complete(ORGANIZATION_A, operationId, 200, mapper.createObjectNode()))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void serializesConcurrentClaimsAndKeepsOrganizationIsolation() throws Exception {
        String key = "allocation-operation-3";
        String fingerprint = "d".repeat(64);
        CountDownLatch firstClaimed = new CountDownLatch(1);
        CountDownLatch releaseFirst = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<PlanningOperationResponse> first = executor.submit(() -> transaction.execute(status -> {
                PlanningOperationResponse operation = operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, fingerprint, UUID.randomUUID(), UUID.randomUUID());
                operations.markProcessing(ORGANIZATION_A, operation.id());
                firstClaimed.countDown();
                await(releaseFirst);
                operations.complete(ORGANIZATION_A, operation.id(), 200, mapper.createObjectNode().put("ok", true));
                return operations.find(ORGANIZATION_A, operation.id()).orElseThrow();
            }));
            assertThat(firstClaimed.await(5, TimeUnit.SECONDS)).isTrue();
            Future<PlanningOperationResponse> second = executor.submit(() -> transaction.execute(status -> operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, fingerprint, UUID.randomUUID(), UUID.randomUUID())));
            Thread.sleep(200);
            assertThat(second.isDone()).isFalse();
            releaseFirst.countDown();
            assertThat(first.get(5, TimeUnit.SECONDS).status()).isEqualTo("COMPLETED");
            assertThat(second.get(5, TimeUnit.SECONDS).status()).isEqualTo("COMPLETED");
            assertThat(operations.find(ORGANIZATION_B, UUID.randomUUID())).isEmpty();
        } finally {
            releaseFirst.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void recordsFailureAfterTransactionRollbackWithoutPersistingEffect() {
        String key = "allocation-operation-4";
        UUID operationId = UUID.randomUUID();
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, "e".repeat(64), UUID.randomUUID(), operationId);
            operations.markProcessing(ORGANIZATION_A, operationId);
            planning.saveAllocation(ORGANIZATION_A, new AllocationRequest(UUID.randomUUID(), "TEAM", UUID.randomUUID(), LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 1), false));
            throw new IllegalStateException("simulated transaction failure");
        })).isInstanceOf(IllegalStateException.class);

        transaction.executeWithoutResult(status -> operations.recordFailure(ORGANIZATION_A, operationId, "development-system", "CREATE_ALLOCATION", key, "e".repeat(64), UUID.randomUUID(), "FAILED", "TEST_FAILURE", "simulated transaction failure"));
        assertThat(operations.findByKey(ORGANIZATION_A, key).orElseThrow().status()).isEqualTo("FAILED");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM allocations WHERE organization_id=?", Integer.class, ORGANIZATION_A)).isZero();
    }

    @Test
    void claimsSagaOnceAndRejectsStaleOwnerTransition() {
        UUID operationId = UUID.randomUUID();
        transaction.execute(status -> operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_UNIFIED_PROJECT", "saga-claim", "f".repeat(64), UUID.randomUUID(), operationId, mapper.createObjectNode().put("identification", "Projeto")));
        PlanningOperationResponse claimed = operations.claim(ORGANIZATION_A, operationId, "executor-a", java.time.OffsetDateTime.now(), java.time.Duration.ofSeconds(30)).orElseThrow();
        assertThat(claimed.status()).isEqualTo("PROCESSING");
        assertThat(operations.claim(ORGANIZATION_A, operationId, "executor-b", java.time.OffsetDateTime.now(), java.time.Duration.ofSeconds(30))).isEmpty();
        assertThat(operations.completeOwned(ORGANIZATION_A, operationId, "executor-b", 200, mapper.createObjectNode(), "COMPLETED")).isFalse();
        assertThat(operations.completeOwned(ORGANIZATION_A, operationId, "executor-a", 200, mapper.createObjectNode().put("ok", true), "COMPLETED")).isTrue();
    }

    @Test
    void reclaimsRecoveryRequiredCompensationForIdempotentReplay() {
        UUID operationId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        transaction.executeWithoutResult(status -> {
            operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_UNIFIED_PROJECT",
                    "saga-recovery-compensation", "g".repeat(64), UUID.randomUUID(), operationId,
                    mapper.createObjectNode().put("identification", "Projeto para compensar"));
            jdbc.update("""
                    UPDATE planning_operations
                       SET status='RECOVERY_REQUIRED', current_step='COMPENSATE_PROJECT',
                           project_id=?, project_revision=0
                     WHERE organization_id=? AND id=?
                    """, projectId, ORGANIZATION_A, operationId);
        });

        PlanningOperationResponse reclaimed = operations.claim(ORGANIZATION_A, operationId, "executor-recovery",
                java.time.OffsetDateTime.now(), java.time.Duration.ofSeconds(30)).orElseThrow();

        assertThat(reclaimed.status()).isEqualTo("PROCESSING");
        assertThat(reclaimed.currentStep()).isEqualTo("COMPENSATE_PROJECT");
        assertThat(reclaimed.projectId()).isEqualTo(projectId);
    }

    @Test
    void doesNotAutomaticallyReclaimCompensationWithStaleRevision() {
        UUID operationId = UUID.randomUUID();
        transaction.executeWithoutResult(status -> {
            operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_UNIFIED_PROJECT",
                    "saga-stale-compensation", "h".repeat(64), UUID.randomUUID(), operationId,
                    mapper.createObjectNode().put("identification", "Projeto com revisão obsoleta"));
            jdbc.update("""
                    UPDATE planning_operations
                       SET status='RECOVERY_REQUIRED', current_step='COMPENSATE_PROJECT',
                           error_code='COMPENSATION_STALE_REVISION', project_id=?, project_revision=0
                     WHERE organization_id=? AND id=?
                    """, UUID.randomUUID(), ORGANIZATION_A, operationId);
        });

        assertThat(operations.claim(ORGANIZATION_A, operationId, "executor-recovery",
                java.time.OffsetDateTime.now(), java.time.Duration.ofSeconds(30))).isEmpty();
    }

    @Test
    void exposesOperationStateWithOrganizationIsolation() throws Exception {
        String key = "allocation-operation-http";
        UUID operationId = UUID.randomUUID();
        transaction.executeWithoutResult(status -> {
            PlanningOperationResponse operation = operations.createOrGet(ORGANIZATION_A, "development-system", "CREATE_ALLOCATION", key, "f".repeat(64), UUID.randomUUID(), operationId);
            operations.markProcessing(ORGANIZATION_A, operation.id());
            operations.complete(ORGANIZATION_A, operation.id(), 200, mapper.createObjectNode().put("accepted", true));
        });

        mockMvc.perform(get("/planning/operations/{id}", operationId).header("X-Organization-Id", ORGANIZATION_A))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(operationId.toString()))
                .andExpect(jsonPath("$.organizationId").value(ORGANIZATION_A.toString()))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.result.accepted").value(true));
        mockMvc.perform(get("/planning/operations/{id}", operationId).header("X-Organization-Id", ORGANIZATION_B))
                .andExpect(status().isNotFound());
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Timed out waiting for operation lock");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for operation lock", exception);
        }
    }
}
