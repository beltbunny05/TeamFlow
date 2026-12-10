package com.teamflow.planning.api;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record OperationalDiagnosticResponse(UUID id, UUID organizationId, UUID allocationId,
                                            String code, String category, String severity,
                                            String resourceType, UUID resourceId, UUID projectId,
                                            List<UUID> relatedCommitmentIds, LocalDate startDate,
                                            LocalDate endDate, String description, String state,
                                            long planningRevision, OffsetDateTime updatedAt) {
}
