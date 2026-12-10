package com.teamflow.planning;

import com.teamflow.planning.service.SagaRetryPolicy;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;

class SagaRetryPolicyTest {
    @Test
    void exponentialDelayIsBoundedAndDeterministicWithSeed() {
        SagaRetryPolicy policy = new SagaRetryPolicy(5, Duration.ofMillis(100), Duration.ofMillis(500), 0);
        assertThat(policy.delay(1, new Random(1))).isEqualTo(Duration.ofMillis(100));
        assertThat(policy.delay(3, new Random(1))).isEqualTo(Duration.ofMillis(400));
        assertThat(policy.delay(5, new Random(1))).isEqualTo(Duration.ofMillis(500));
    }

    @Test
    void jitterRemainsInsideConfiguredBounds() {
        SagaRetryPolicy policy = new SagaRetryPolicy(5, Duration.ofMillis(100), Duration.ofMillis(500), 0.2);
        Duration delay = policy.delay(2, new Random(4));
        assertThat(delay.toMillis()).isBetween(160L, 240L);
    }
}
