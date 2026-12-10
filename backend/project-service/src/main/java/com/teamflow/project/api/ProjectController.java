package com.teamflow.project.api;

import com.teamflow.project.service.ProjectService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;
import java.util.Map;

@RestController
@RequestMapping("/projects")
@Validated
public class ProjectController {
    private final ProjectService service;
    private final UUID defaultOrganizationId;

    public ProjectController(ProjectService service,
                             @Value("${teamflow.organization.default-id}") UUID defaultOrganizationId) {
        this.service = service;
        this.defaultOrganizationId = defaultOrganizationId;
    }

    @PostMapping
    public ProjectResponse create(@RequestHeader(value = "X-Organization-Id", required = false) UUID organizationId,
                                  @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                  @Valid @RequestBody ProjectRequest request) {
        UUID org = resolveOrganization(organizationId);
        return idempotencyKey == null || idempotencyKey.isBlank() ? service.create(org, request) : service.createIdempotent(org, request, idempotencyKey.trim(), service.fingerprint("CREATE_PROJECT", null, request, 0));
    }

    @GetMapping
    public ProjectPageResponse list(@RequestHeader(value = "X-Organization-Id", required = false) UUID organizationId,
                                    @RequestParam(defaultValue = "0") @Min(0) int page,
                                    @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.list(resolveOrganization(organizationId), page, size);
    }

    @GetMapping("/{id}")
    public ProjectResponse findById(@RequestHeader(value = "X-Organization-Id", required = false) UUID organizationId,
                                    @PathVariable UUID id) {
        return service.findById(resolveOrganization(organizationId), id);
    }

    @PutMapping("/{id}")
    public ProjectResponse update(@RequestHeader(value = "X-Organization-Id", required = false) UUID organizationId,
                                 @PathVariable UUID id,
                                 @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                 @RequestHeader(value = "If-Match", required = false) Long expectedRevision,
                                 @Valid @RequestBody ProjectRequest request) {
        UUID org = resolveOrganization(organizationId);
        if (idempotencyKey == null || idempotencyKey.isBlank() || expectedRevision == null) return service.update(org, id, request);
        return service.updateIdempotent(org, id, request, expectedRevision, idempotencyKey.trim(), service.fingerprint("UPDATE_PROJECT", id, request, expectedRevision));
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/{id}")
    public ProjectResponse delete(@RequestHeader("X-Organization-Id") UUID organizationId, @PathVariable UUID id,
                                  @RequestHeader("Idempotency-Key") String key, @RequestHeader("If-Match") long revision) {
        UUID org = resolveOrganization(organizationId);
        return service.deleteIdempotent(org, id, revision, key.trim(), service.fingerprint("DELETE_PROJECT", id, Map.of(), revision));
    }

    @org.springframework.web.bind.annotation.PostMapping("/{id}/restore")
    public ProjectResponse restore(@RequestHeader("X-Organization-Id") UUID organizationId, @PathVariable UUID id,
                                   @RequestHeader("Idempotency-Key") String key, @RequestHeader("If-Match") long revision) {
        UUID org = resolveOrganization(organizationId);
        return service.restoreIdempotent(org, id, revision, key.trim(), service.fingerprint("RESTORE_PROJECT", id, Map.of(), revision));
    }

    private UUID resolveOrganization(UUID organizationId) {
        return organizationId == null ? defaultOrganizationId : organizationId;
    }
}
