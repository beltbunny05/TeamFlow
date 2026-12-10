package com.teamflow.planning.client;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.List;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Component
public class TeamClient {
    private final RestClient client;

    public TeamClient(@Value("${TEAM_SERVICE_URL:http://team-service:8082}") String baseUrl,
                      @Value("${TEAMFLOW_CLIENT_CONNECT_TIMEOUT_MS:1500}") int connectTimeout,
                      @Value("${TEAMFLOW_CLIENT_READ_TIMEOUT_MS:3000}") int readTimeout) {
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(factory(connectTimeout, readTimeout)).build();
    }

    public RemoteTeam getTeam(UUID organizationId, UUID teamId) {
        try {
            RemoteTeam team = client.get().uri("/teams/{id}", teamId).header("X-Organization-Id", organizationId.toString())
                    .retrieve().body(RemoteTeam.class);
            if (team == null || !organizationId.equals(team.organizationId())) {
                throw new RemoteReferenceNotFoundException("Team is not available in the organization");
            }
            return team;
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) {
                throw new RemoteReferenceNotFoundException("Team not found: " + teamId);
            }
            throw dependency("Team Service returned " + exception.getStatusCode(), exception);
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
        }
    }

    public RemoteEmployee getEmployee(UUID organizationId, UUID employeeId) {
        try {
            RemoteEmployee employee = client.get().uri("/employees/{id}", employeeId)
                    .header("X-Organization-Id", organizationId.toString()).retrieve().body(RemoteEmployee.class);
            if (employee == null || !organizationId.equals(employee.organizationId())) {
                throw new RemoteReferenceNotFoundException("Employee is not available in the organization");
            }
            return employee;
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) {
                throw new RemoteReferenceNotFoundException("Employee not found: " + employeeId);
            }
            throw dependency("Team Service returned " + exception.getStatusCode(), exception);
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
        }
    }

    public List<RemoteTeam> listTeams(UUID organizationId) {
        try {
            List<RemoteTeam> result = new ArrayList<>(); Set<UUID> seen = new HashSet<>(); int pageNumber = 0; int totalPages; long totalElements;
            do {
                TeamPage page = teamPage(pageNumber, organizationId); validatePage(page, pageNumber, "teams"); totalPages = page.totalPages(); totalElements = page.totalElements();
                for (RemoteTeam team : page.content()) {
                    if (!organizationId.equals(team.organizationId())) throw new RemoteReferenceNotFoundException("Team response crossed organization boundary");
                    if (!seen.add(team.id())) throw new RemoteDependencyException("Team response contains duplicate records across pages");
                    result.add(team);
                }
                pageNumber++; if (pageNumber > 1000) throw new RemoteDependencyException("Team pagination exceeded the safety limit");
            } while (pageNumber < totalPages);
            if (result.size() != totalElements) throw new RemoteDependencyException("Team pagination metadata is inconsistent");
            return result;
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
        }
    }

    public RemoteOrganizationLocation organizationLocation(UUID organizationId) {
        try {
            RemoteOrganizationLocation location = client.get().uri("/organization-settings/base-location")
                    .header("X-Organization-Id", organizationId.toString()).retrieve().body(RemoteOrganizationLocation.class);
            if (location == null || !organizationId.equals(location.organizationId())) throw new RemoteReferenceNotFoundException("Organization location is not available");
            return location;
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 404) throw new RemoteReferenceNotFoundException("Organization location not found");
            throw dependency("Team Service returned " + exception.getStatusCode(), exception);
        } catch (RestClientException exception) { throw dependency("Team Service is unavailable", exception); }
    }

    public List<RemoteEmployee> listEmployees(UUID organizationId) {
        try {
            List<RemoteEmployee> result = new ArrayList<>(); Set<UUID> seen = new HashSet<>(); int pageNumber = 0; int totalPages; long totalElements;
            do {
                EmployeePage page = employeePage(pageNumber, organizationId); validatePage(page, pageNumber, "employees"); totalPages = page.totalPages(); totalElements = page.totalElements();
                for (RemoteEmployee employee : page.content()) {
                    if (!organizationId.equals(employee.organizationId())) throw new RemoteReferenceNotFoundException("Employee response crossed organization boundary");
                    if (!seen.add(employee.id())) throw new RemoteDependencyException("Employee response contains duplicate records across pages");
                    result.add(employee);
                }
                pageNumber++; if (pageNumber > 1000) throw new RemoteDependencyException("Employee pagination exceeded the safety limit");
            } while (pageNumber < totalPages);
            if (result.size() != totalElements) throw new RemoteDependencyException("Employee pagination metadata is inconsistent");
            return result;
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
        }
    }

    public List<RemoteMembership> employeesForTeam(UUID organizationId, UUID teamId) {
        try {
            List<RemoteMembership> memberships = client.get().uri("/employees/teams/{teamId}/employees", teamId)
                    .header("X-Organization-Id", organizationId.toString()).retrieve()
                    .body(new ParameterizedTypeReference<List<RemoteMembership>>() {});
            return memberships == null ? List.of() : memberships;
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
        }
    }

    public List<RemoteMembership> teamsForEmployee(UUID organizationId, UUID employeeId) {
        try {
            List<RemoteMembership> memberships = client.get().uri("/employees/{employeeId}/teams", employeeId)
                    .header("X-Organization-Id", organizationId.toString()).retrieve()
                    .body(new ParameterizedTypeReference<List<RemoteMembership>>() {});
            return memberships == null ? List.of() : memberships;
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
        }
    }

    public List<RemoteUnavailability> unavailability(UUID organizationId, UUID employeeId) {
        try {
            List<RemoteUnavailability> values = client.get().uri("/employees/{employeeId}/unavailability", employeeId)
                    .header("X-Organization-Id", organizationId.toString()).retrieve()
                    .body(new ParameterizedTypeReference<List<RemoteUnavailability>>() {});
            return values == null ? List.of() : values;
        } catch (RestClientException exception) {
            throw dependency("Team Service is unavailable", exception);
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

    private TeamPage teamPage(int number, UUID organizationId) {
        return client.get().uri(uriBuilder -> uriBuilder.path("/teams").queryParam("page", number).queryParam("size", 100).build()).header("X-Organization-Id", organizationId.toString()).retrieve().body(new ParameterizedTypeReference<TeamPage>() {});
    }
    private EmployeePage employeePage(int number, UUID organizationId) {
        return client.get().uri(uriBuilder -> uriBuilder.path("/employees").queryParam("page", number).queryParam("size", 100).build()).header("X-Organization-Id", organizationId.toString()).retrieve().body(new ParameterizedTypeReference<EmployeePage>() {});
    }
    private void validatePage(Page page, int expectedPage, String resource) {
        if (page == null || page.content() == null || page.page() != expectedPage || page.size() < 1 || page.size() > 100 || page.totalPages() < 0 || page.totalElements() < 0 || (page.totalPages() == 0 && page.totalElements() != 0) || (page.totalPages() > 0 && page.totalElements() == 0) || page.content().size() > page.size()) throw new RemoteDependencyException("Inconsistent " + resource + " pagination response");
    }
    private interface Page { List<?> content(); int page(); int size(); long totalElements(); int totalPages(); }
    private record TeamPage(List<RemoteTeam> content, int page, int size, long totalElements, int totalPages) implements Page {}
    private record EmployeePage(List<RemoteEmployee> content, int page, int size, long totalElements, int totalPages) implements Page {}
}
