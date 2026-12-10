package com.teamflow.planning.service;

import java.time.Duration;
import java.util.Random;

public record SagaRetryPolicy(int maxAttempts, Duration initialDelay, Duration maxDelay, double jitter) {
    public Duration delay(int attempt, Random random) {
        if (attempt < 1) throw new IllegalArgumentException("attempt must be positive");
        long exponential = Math.min(maxDelay.toMillis(), initialDelay.toMillis() * (1L << Math.min(30, attempt - 1)));
        long spread = (long) (exponential * Math.max(0, Math.min(1, jitter)));
        long value = exponential - spread + (spread * 2L == 0 ? 0 : random.nextLong(spread * 2L + 1));
        return Duration.ofMillis(Math.max(0, Math.min(maxDelay.toMillis(), value)));
    }
}
