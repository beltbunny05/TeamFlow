CREATE TABLE planning_operations (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    actor_id VARCHAR(100) NOT NULL,
    operation_type VARCHAR(80) NOT NULL,
    idempotency_key VARCHAR(200) NOT NULL,
    request_fingerprint CHAR(64) NOT NULL,
    correlation_id UUID NOT NULL,
    status VARCHAR(30) NOT NULL,
    result_status INTEGER,
    result_body JSONB,
    error_code VARCHAR(80),
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CHECK (status IN ('RECEIVED', 'PROCESSING', 'COMPLETED', 'RETRYABLE_FAILURE', 'FAILED')),
    CHECK (result_status IS NULL OR result_status BETWEEN 100 AND 599)
);

CREATE UNIQUE INDEX uq_planning_operations_org_idempotency
    ON planning_operations (organization_id, idempotency_key);
CREATE INDEX idx_planning_operations_org_created
    ON planning_operations (organization_id, created_at, id);
