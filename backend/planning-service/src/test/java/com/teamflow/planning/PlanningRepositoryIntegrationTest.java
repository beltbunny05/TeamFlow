package com.teamflow.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.teamflow.planning.api.*;
import com.teamflow.planning.repository.PlanningRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Testcontainers
class PlanningRepositoryIntegrationTest {
    private static final UUID ORGANIZATION_A = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID ORGANIZATION_B = UUID.fromString("22222222-2222-2222-2222-222222222222");

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("planning_db")
            .withUsername("teamflow")
            .withPassword("teamflow_test");

    @Autowired
    private PlanningRepository repository;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @AfterEach
    void cleanDatabase() {
        jdbc.update("DELETE FROM allocation_exceptions");
        jdbc.update("DELETE FROM allocation_member_snapshots");
        jdbc.update("DELETE FROM planning_change_log");
        jdbc.update("DELETE FROM transports");
        jdbc.update("DELETE FROM allocations");
        jdbc.update("DELETE FROM planning_proposals");
        jdbc.update("DELETE FROM planning_state");
    }

    @Test
    void appliesFlywayAndPersistsSnapshotsTransportsAndExceptions() {
        UUID project = UUID.randomUUID();
        UUID team = UUID.randomUUID();
        UUID employeeA = UUID.randomUUID();
        UUID employeeB = UUID.randomUUID();

        AllocationResponse allocation = repository.saveAllocation(ORGANIZATION_A,
                new AllocationRequest(project, "TEAM", team, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 3), true),
                Set.of(employeeA, employeeB));
        TransportResponse pending = repository.saveTransport(ORGANIZATION_A,
                new TransportRequest("EMPLOYEE", employeeA, "São Paulo", "Campinas", LocalDate.of(2026, 12, 4), null));
        TransportResponse confirmed = repository.saveTransport(ORGANIZATION_A,
                new TransportRequest("TEAM", team, "Campinas", "Santos", LocalDate.of(2026, 12, 5), 2));
        UUID originProject = UUID.randomUUID();
        UUID destinationProject = UUID.randomUUID();
        TransportResponse linked = repository.saveTransport(ORGANIZATION_A,
                new TransportRequest("TEAM", team, "Santos", "Franca", LocalDate.of(2026, 12, 8), 1, originProject, destinationProject));
        AllocationExceptionResponse exception = repository.saveException(ORGANIZATION_A, allocation.id(),
                new AllocationExceptionRequest(employeeB, "EXCLUDE", LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 2), null, null, null, "Ausência temporária"));

        assertThat(repository.hasMemberSnapshot(ORGANIZATION_A, allocation.id())).isTrue();
        assertThat(repository.allocation(ORGANIZATION_A, allocation.id()).orElseThrow().memberIds())
                .containsExactlyInAnyOrder(employeeA, employeeB);
        assertThat(repository.transport(ORGANIZATION_A, pending.id()).orElseThrow())
                .extracting(TransportResponse::status, TransportResponse::durationDays, TransportResponse::arrivalDate)
                .containsExactly("PENDING", null, null);
        assertThat(confirmed.arrivalDate()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(linked).extracting(TransportResponse::originProjectId, TransportResponse::destinationProjectId)
                .containsExactly(originProject, destinationProject);
        assertThat(repository.exceptions(ORGANIZATION_A, allocation.id())).extracting(AllocationExceptionResponse::id).containsExactly(exception.id());
        assertThat(jdbc.queryForObject("SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1", Integer.class)).isEqualTo(8);
    }

    @Test
    void isolatesOrganizationsAndVersions() {
        ObjectNode payload = mapper.createObjectNode().put("explanation", "teste");
        payload.putArray("items");
        ProposalResponse proposalA = repository.saveProposal(ORGANIZATION_A, repository.nextProposalVersion(ORGANIZATION_A), 0, "A", payload);
        ProposalResponse proposalB = repository.saveProposal(ORGANIZATION_B, repository.nextProposalVersion(ORGANIZATION_B), 0, "B", payload);

        assertThat(repository.proposals(ORGANIZATION_A)).extracting(ProposalResponse::id).containsExactly(proposalA.id());
        assertThat(repository.proposals(ORGANIZATION_B)).extracting(ProposalResponse::id).containsExactly(proposalB.id());
        assertThat(repository.proposal(ORGANIZATION_A, proposalB.id())).isEmpty();
        assertThat(repository.currentRevision(ORGANIZATION_A)).isZero();
        assertThat(repository.currentRevision(ORGANIZATION_B)).isZero();
    }

    @Test
    void rollsBackAllocationAndSnapshotTogether() {
        UUID allocationId = UUID.randomUUID();
        UUID employee = UUID.randomUUID();

        assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(status -> {
            AllocationResponse allocation = repository.saveAllocation(ORGANIZATION_A,
                    new AllocationRequest(UUID.randomUUID(), "TEAM", UUID.randomUUID(), LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 1), false),
                    Set.of(employee));
            assertThat(allocation.id()).isNotEqualTo(allocationId);
            throw new IllegalStateException("rollback test");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM allocations WHERE organization_id=?", Integer.class, ORGANIZATION_A)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM allocation_member_snapshots WHERE organization_id=?", Integer.class, ORGANIZATION_A)).isZero();
        assertThat(repository.currentRevision(ORGANIZATION_A)).isZero();
    }

    @Test
    void serializesOrganizationMutationsWithDatabaseLock() throws Exception {
        CountDownLatch firstLockAcquired = new CountDownLatch(1);
        CountDownLatch releaseFirst = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Void> first = executor.submit(() -> {
                transactionTemplate.executeWithoutResult(status -> {
                    repository.lockOrganization(ORGANIZATION_A);
                    firstLockAcquired.countDown();
                    await(releaseFirst);
                });
                return null;
            });
            assertThat(firstLockAcquired.await(5, TimeUnit.SECONDS)).isTrue();

            Future<Void> second = executor.submit(() -> {
                transactionTemplate.executeWithoutResult(status -> repository.lockOrganization(ORGANIZATION_A));
                return null;
            });
            Thread.sleep(250);
            assertThat(second.isDone()).isFalse();

            releaseFirst.countDown();
            first.get(5, TimeUnit.SECONDS);
            second.get(5, TimeUnit.SECONDS);
        } finally {
            releaseFirst.countDown();
            executor.shutdownNow();
        }
    }

    private void await(CountDownLatch latch) {
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Timed out waiting for lock test");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted lock test", e);
        }
    }
}
