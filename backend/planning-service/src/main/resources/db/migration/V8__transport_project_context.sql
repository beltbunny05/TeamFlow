ALTER TABLE transports ADD COLUMN origin_project_id UUID;
ALTER TABLE transports ADD COLUMN destination_project_id UUID;

CREATE INDEX idx_transports_project_context
    ON transports(organization_id, origin_project_id, destination_project_id);
