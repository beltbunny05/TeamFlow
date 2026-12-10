package com.teamflow.planning.api;

import java.util.List;

public record DirectAllocationResponse(AllocationResponse allocation,
                                       List<OperationalDiagnosticResponse> diagnostics,
                                       String persistenceStatus,
                                       String evaluationStatus) {
}
