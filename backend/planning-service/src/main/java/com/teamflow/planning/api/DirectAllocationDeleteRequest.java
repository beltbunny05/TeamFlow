package com.teamflow.planning.api;

import jakarta.validation.constraints.NotNull;

public record DirectAllocationDeleteRequest(@NotNull Long expectedRevision) {
}
