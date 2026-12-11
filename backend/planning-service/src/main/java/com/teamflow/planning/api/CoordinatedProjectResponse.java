package com.teamflow.planning.api;

import com.teamflow.planning.client.RemoteProject;

import java.util.List;

public record CoordinatedProjectResponse(
        RemoteProject project,
        List<AllocationResponse> allocations,
        String persistenceStatus,
        String evaluationStatus) {}
