package com.teamflow.planning.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.Map;

@Component
public class ProjectClient {
    private final RestClient client;

    public ProjectClient(@Value("${PROJECT_SERVICE_URL:http://project-service:8083}") String baseUrl,
                         @Value("${TEAMFLOW_CLIENT_CONNECT_TIMEOUT_MS:1500}") int connectTimeout,
                         @Value("${TEAMFLOW_CLIENT_READ_TIMEOUT_MS:3000}") int readTimeout) {
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(factory(connectTimeout, readTimeout)).build();
    }

    public RemoteProject get(UUID organizationId, UUID projectId) {
        try {
            RemoteProject project = client.get().uri("/projects/{id}", projectId)
                    .header("X-Organization-Id", organizationId.toString()).retrieve().body(RemoteProject.class);
            if (project == null || !organizationId.equals(project.organizationId())) {
                throw new RemoteReferenceNotFoundException("Project is not available in the organization");
            }
            return project;
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) {
                throw new RemoteReferenceNotFoundException("Project not found: " + projectId);
            }
            throw dependency("Project Service returned " + exception.getStatusCode(), exception);
        } catch (RestClientException exception) {
            throw dependency("Project Service is unavailable", exception);
        }
    }

    public RemoteProject create(UUID organizationId, Map<String, Object> request, String idempotencyKey, UUID correlationId) {
        try {
            return client.post().uri("/projects").header("X-Organization-Id", organizationId.toString()).header("Idempotency-Key", idempotencyKey)
                    .header("X-Correlation-Id", correlationId.toString()).body(request).retrieve().body(RemoteProject.class);
        } catch (RestClientResponseException exception) { throw dependency("Project Service returned " + exception.getStatusCode(), exception); }
        catch (RestClientException exception) { throw dependency("Project Service is unavailable", exception); }
    }

    public RemoteProject update(UUID organizationId, UUID projectId, Map<String, Object> request,
                                long revision, String idempotencyKey, UUID correlationId) {
        try {
            return client.put().uri("/projects/{id}", projectId)
                    .header("X-Organization-Id", organizationId.toString())
                    .header("Idempotency-Key", idempotencyKey)
                    .header("X-Correlation-Id", correlationId.toString())
                    .header("If-Match", Long.toString(revision)).body(request).retrieve().body(RemoteProject.class);
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 409) throw new RemoteRevisionConflictException("Project revision is stale", exception);
            throw dependency("Project Service returned " + exception.getStatusCode(), exception);
        } catch (RestClientException exception) { throw dependency("Project Service is unavailable", exception); }
    }

    public RemoteProject restore(UUID organizationId, UUID projectId, String idempotencyKey,
                                 UUID correlationId, long revision) {
        try {
            return client.post().uri("/projects/{id}/restore", projectId)
                    .header("X-Organization-Id", organizationId.toString())
                    .header("Idempotency-Key", idempotencyKey)
                    .header("X-Correlation-Id", correlationId.toString())
                    .header("If-Match", Long.toString(revision)).retrieve().body(RemoteProject.class);
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 409) throw new RemoteRevisionConflictException("Project restoration revision is stale", exception);
            throw dependency("Project Service returned " + exception.getStatusCode(), exception);
        } catch (RestClientException exception) { throw dependency("Project Service is unavailable", exception); }
    }

    public RemoteProject delete(UUID organizationId, UUID projectId, String idempotencyKey, UUID correlationId, long revision) {
        try {
            return client.delete().uri("/projects/{id}", projectId).header("X-Organization-Id", organizationId.toString())
                    .header("Idempotency-Key", idempotencyKey).header("X-Correlation-Id", correlationId.toString())
                    .header("If-Match", Long.toString(revision)).retrieve().body(RemoteProject.class);
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 409) {
                throw new RemoteRevisionConflictException("Project compensation revision is stale", exception);
            }
            throw dependency("Project Service returned " + exception.getStatusCode(), exception);
        }
        catch (RestClientException exception) { throw dependency("Project Service is unavailable", exception); }
    }

    public List<RemoteProject> list(UUID organizationId) {
        try {
            List<RemoteProject> result = new ArrayList<>();
            Set<UUID> seen = new HashSet<>();
            int pageNumber = 0;
            int totalPages;
            long totalElements;
            do {
                ProjectPage page = page(pageNumber, organizationId);
                validatePage(page, pageNumber, "projects");
                totalPages = page.totalPages(); totalElements = page.totalElements();
                for (RemoteProject project : page.content()) {
                    if (!organizationId.equals(project.organizationId())) throw new RemoteReferenceNotFoundException("Project response crossed organization boundary");
                    if (!seen.add(project.id())) throw new RemoteDependencyException("Project response contains duplicate records across pages");
                    result.add(project);
                }
                pageNumber++;
                if (pageNumber > 1000) throw new RemoteDependencyException("Project pagination exceeded the safety limit");
            } while (pageNumber < totalPages);
            if (result.size() != totalElements) throw new RemoteDependencyException("Project pagination metadata is inconsistent");
            return result;
        } catch (RestClientException exception) {
            throw dependency("Project Service is unavailable", exception);
        }
    }

    private RemoteDependencyException dependency(String message, Throwable cause) {
        return new RemoteDependencyException(message, cause);
    }

    private SimpleClientHttpRequestFactory factory(int connectTimeout, int readTimeout) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(connectTimeout));
        factory.setReadTimeout(Duration.ofMillis(readTimeout));
        return factory;
    }

    private ProjectPage page(int number, UUID organizationId) {
        return client.get().uri(uriBuilder -> uriBuilder.path("/projects").queryParam("page", number).queryParam("size", 100).build())
                .header("X-Organization-Id", organizationId.toString()).retrieve().body(new ParameterizedTypeReference<ProjectPage>() {});
    }

    private void validatePage(ProjectPage page, int expectedPage, String resource) {
        if (page == null || page.content() == null || page.page() != expectedPage || page.size() < 1 || page.size() > 100 || page.totalPages() < 0 || page.totalElements() < 0 || (page.totalPages() == 0 && page.totalElements() != 0) || (page.totalPages() > 0 && page.totalElements() == 0)) {
            throw new RemoteDependencyException("Inconsistent " + resource + " pagination response");
        }
        if (page.content().size() > page.size()) throw new RemoteDependencyException("" + resource + " page exceeds its declared size");
    }

    private record ProjectPage(List<RemoteProject> content, int page, int size, long totalElements, int totalPages) {
    }
}
