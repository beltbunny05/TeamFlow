package com.teamflow.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.teamflow.planning.client.ProjectClient;
import com.teamflow.planning.client.RemoteDependencyException;
import com.teamflow.planning.client.TeamClient;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RemotePaginationTest {
    private static final UUID ORGANIZATION = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private final ObjectMapper mapper = new ObjectMapper();
    private HttpServer server;
    private AtomicInteger requests;
    private volatile int benchmarkTotal;

    @BeforeEach
    void start() throws IOException {
        requests = new AtomicInteger();
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.start();
    }

    @AfterEach
    void stop() { server.stop(0); }

    @Test
    void retrievesAllProjectTeamAndEmployeePagesWithoutDuplicates() {
        server.createContext("/projects", exchange -> page(exchange, "projects", 101, 100));
        server.createContext("/teams", exchange -> page(exchange, "teams", 250, 100));
        server.createContext("/employees", exchange -> page(exchange, "employees", 250, 100));
        String baseUrl = "http://localhost:" + server.getAddress().getPort();

        assertThat(new ProjectClient(baseUrl, 1000, 1000).list(ORGANIZATION)).hasSize(101);
        assertThat(new TeamClient(baseUrl, 1000, 1000).listTeams(ORGANIZATION)).hasSize(250);
        assertThat(new TeamClient(baseUrl, 1000, 1000).listEmployees(ORGANIZATION)).hasSize(250);
        assertThat(requests.get()).isEqualTo(8);
    }

    @Test
    void rejectsDuplicateRecordsAndInconsistentMetadata() {
        server.createContext("/projects", exchange -> {
            int page = queryPage(exchange);
            if (page == 0) write(exchange, page("projects", List.of("same"), 0, 2, 100, 2));
            else write(exchange, page("projects", List.of("same"), 1, 2, 100, 2));
        });
        assertThatThrownBy(() -> new ProjectClient("http://localhost:" + server.getAddress().getPort(), 1000, 1000).list(ORGANIZATION))
                .isInstanceOf(RemoteDependencyException.class)
                .hasMessageContaining("duplicate");
    }

    @Test
    void rejectsMetadataThatClaimsRecordsWereOmitted() {
        server.createContext("/projects", exchange -> write(exchange, page("projects", records("project", 100), 0, 101, 100, 2)));
        assertThatThrownBy(() -> new ProjectClient("http://localhost:" + server.getAddress().getPort(), 1000, 1000).list(ORGANIZATION))
                .isInstanceOf(RemoteDependencyException.class)
                .hasMessageContaining("pagination");
    }

    @Test
    void rejectsRecordsFromAnotherOrganization() {
        server.createContext("/teams", exchange -> {
            var body = page("teams", List.of("foreign"), 0, 1, 100, 1);
            ((com.fasterxml.jackson.databind.node.ObjectNode) body.withArray("content").get(0)).put("organizationId", UUID.randomUUID().toString());
            write(exchange, body);
        });
        assertThatThrownBy(() -> new TeamClient("http://localhost:" + server.getAddress().getPort(), 1000, 1000).listTeams(ORGANIZATION))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("organization");
    }

    @Test
    void acceptsAnEmptyPageSetAndACompleteShortPage() {
        server.createContext("/projects", exchange -> write(exchange, page("projects", List.of(), 0, 0, 100, 0)));
        assertThat(new ProjectClient("http://localhost:" + server.getAddress().getPort(), 1000, 1000).list(ORGANIZATION)).isEmpty();

        server.removeContext("/projects");
        server.createContext("/projects", exchange -> write(exchange, page("projects", records("project", 40), 0, 40, 100, 1)));
        assertThat(new ProjectClient("http://localhost:" + server.getAddress().getPort(), 1000, 1000).list(ORGANIZATION)).hasSize(40);
    }

    @Test
    void measuresRepresentativePaginationVolumes() {
        server.createContext("/employees", exchange -> page(exchange, "employees", benchmarkTotal, 100));
        String baseUrl = "http://localhost:" + server.getAddress().getPort();
        for (int total : List.of(40, 100, 250)) {
            benchmarkTotal = total;
            requests.set(0);
            long started = System.nanoTime();
            assertThat(new TeamClient(baseUrl, 1000, 1000).listEmployees(ORGANIZATION)).hasSize(total);
            long elapsedMs = (System.nanoTime() - started) / 1_000_000;
            int expectedPages = (int) Math.ceil(total / 100.0);
            assertThat(requests.get()).isEqualTo(expectedPages);
            System.out.printf("PAGINATION_BENCHMARK records=%d pages=%d calls=%d elapsedMs=%d complete=true%n", total, expectedPages, requests.get(), elapsedMs);
        }
    }

    @Test
    void doesNotSilentlyAcceptASecondPageFailure() {
        server.createContext("/teams", exchange -> {
            int page = queryPage(exchange);
            if (page == 0) write(exchange, page("teams", records("team", 100), 100, 250, 3));
            else { exchange.sendResponseHeaders(503, 0); exchange.close(); }
        });
        assertThatThrownBy(() -> new TeamClient("http://localhost:" + server.getAddress().getPort(), 1000, 1000).listTeams(ORGANIZATION))
                .isInstanceOf(RemoteDependencyException.class);
    }

    private void page(HttpExchange exchange, String resource, int total, int size) throws IOException {
        int page = queryPage(exchange); int totalPages = (int) Math.ceil((double) total / size);
        int from = page * size; int to = Math.min(total, from + size);
        write(exchange, page(resource, records(resource.substring(0, resource.length() - 1), from, to), page, total, size, totalPages));
    }

    private com.fasterxml.jackson.databind.node.ObjectNode page(String resource, List<String> ids, int page, long total, int size) {
        return page(resource, ids, page, total, size, (int) Math.ceil((double) total / size));
    }

    private com.fasterxml.jackson.databind.node.ObjectNode page(String resource, List<String> ids, int page, long total, int size, int totalPages) {
        var result = mapper.createObjectNode(); var content = mapper.createArrayNode();
        for (String value : ids) {
            var item = mapper.createObjectNode().put("id", UUID.nameUUIDFromBytes(value.getBytes(StandardCharsets.UTF_8)).toString()).put("organizationId", ORGANIZATION.toString());
            if ("projects".equals(resource)) item.put("identification", value).put("continuousExecution", true);
            if ("teams".equals(resource)) item.put("identification", value).put("totalMembers", 0).put("status", "ACTIVE");
            if ("employees".equals(resource)) item.put("identification", value).put("active", true);
            content.add(item);
        }
        result.set("content", content);
        result.put("page", page).put("size", size).put("totalElements", total).put("totalPages", totalPages);
        return result;
    }

    private List<String> records(String prefix, int count) { return records(prefix, 0, count); }
    private List<String> records(String prefix, int from, int to) { List<String> values = new ArrayList<>(); for (int i = from; i < to; i++) values.add(prefix + "-" + i); return values; }

    private int queryPage(HttpExchange exchange) { String query = exchange.getRequestURI().getQuery(); return Integer.parseInt(query.substring(query.indexOf('=') + 1, query.lastIndexOf('&'))); }
    private void write(HttpExchange exchange, com.fasterxml.jackson.databind.JsonNode body) throws IOException { requests.incrementAndGet(); byte[] bytes = mapper.writeValueAsBytes(body); exchange.getResponseHeaders().set("Content-Type", "application/json"); exchange.sendResponseHeaders(200, bytes.length); exchange.getResponseBody().write(bytes); exchange.close(); }
}
