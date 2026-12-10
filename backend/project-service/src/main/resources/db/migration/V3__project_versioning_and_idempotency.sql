ALTER TABLE projects ADD COLUMN revision BIGINT NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN deleted_at TIMESTAMPTZ;

CREATE TABLE project_operations (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    idempotency_key VARCHAR(200) NOT NULL,
    request_fingerprint CHAR(64) NOT NULL,
    operation_type VARCHAR(40) NOT NULL,
    status VARCHAR(30) NOT NULL,
    result_body JSONB,
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CHECK (status IN ('RECEIVED', 'PROCESSING', 'COMPLETED', 'FAILED'))
);
CREATE UNIQUE INDEX uq_project_operations_org_key ON project_operations (organization_id, idempotency_key);
