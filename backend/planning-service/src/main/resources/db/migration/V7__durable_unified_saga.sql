ALTER TABLE planning_operations DROP CONSTRAINT IF EXISTS planning_operations_status_check;
ALTER TABLE planning_operations ADD CONSTRAINT planning_operations_status_check
    CHECK (status IN ('RECEIVED', 'PROCESSING', 'WAITING_RETRY', 'COMPENSATING', 'COMPLETED', 'COMPENSATED', 'FAILED', 'RECOVERY_REQUIRED', 'RETRYABLE_FAILURE'));

ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS request_body JSONB;
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS current_step VARCHAR(80);
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ;
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS lease_owner VARCHAR(120);
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS lease_until TIMESTAMPTZ;
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS project_id UUID;
ALTER TABLE planning_operations ADD COLUMN IF NOT EXISTS project_revision BIGINT;

CREATE INDEX IF NOT EXISTS idx_planning_operations_recovery
    ON planning_operations (status, next_attempt_at, lease_until, updated_at);

CREATE TABLE planning_operation_steps (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    operation_id UUID NOT NULL REFERENCES planning_operations(id),
    step_key VARCHAR(160) NOT NULL,
    step_type VARCHAR(80) NOT NULL,
    status VARCHAR(30) NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ,
    lease_owner VARCHAR(120),
    lease_until TIMESTAMPTZ,
    result_body JSONB,
    error_code VARCHAR(80),
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT planning_operation_steps_status_check CHECK (status IN ('RECEIVED','PROCESSING','WAITING_RETRY','COMPLETED','FAILED','RECOVERY_REQUIRED')),
    CONSTRAINT planning_operation_steps_operation_fk FOREIGN KEY (operation_id)
        REFERENCES planning_operations(id) DEFERRABLE INITIALLY IMMEDIATE
);

CREATE UNIQUE INDEX uq_planning_operation_steps_key
    ON planning_operation_steps (organization_id, operation_id, step_key);
