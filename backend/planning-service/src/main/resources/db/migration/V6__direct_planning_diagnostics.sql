ALTER TABLE allocations
    ADD COLUMN period_mode VARCHAR(20) NOT NULL DEFAULT 'CUSTOM';

ALTER TABLE allocations
    ADD CONSTRAINT ck_allocations_period_mode CHECK (period_mode IN ('INHERITED', 'CUSTOM'));

CREATE TABLE allocation_diagnostics (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    allocation_id UUID NOT NULL REFERENCES allocations(id),
    logical_key VARCHAR(200) NOT NULL,
    code VARCHAR(80) NOT NULL,
    category VARCHAR(40) NOT NULL,
    severity VARCHAR(40) NOT NULL,
    resource_type VARCHAR(20),
    resource_id UUID,
    project_id UUID,
    related_commitment_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    start_date DATE,
    end_date DATE,
    description VARCHAR(1000) NOT NULL,
    state VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    planning_revision BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CHECK (category IN ('CONFLICT', 'PENDING')),
    CHECK (severity IN ('BLOCKING', 'PLANNING_PENDING', 'WARNING')),
    CHECK (state IN ('ACTIVE', 'RESOLVED')),
    UNIQUE (organization_id, allocation_id, logical_key, state)
);

CREATE INDEX idx_allocation_diagnostics_org_allocation
    ON allocation_diagnostics (organization_id, allocation_id, state);
CREATE INDEX idx_allocation_diagnostics_org_period
    ON allocation_diagnostics (organization_id, start_date, end_date, state);
