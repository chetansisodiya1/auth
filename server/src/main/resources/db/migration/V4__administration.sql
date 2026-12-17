-- Existing accounts remain ordinary users. Only the server operator can nominate the first owner.
ALTER TABLE users
    ADD COLUMN account_role varchar(8) NOT NULL DEFAULT 'USER',
    ADD COLUMN owner_slot tinyint GENERATED ALWAYS AS (IF(account_role = 'OWNER', 1, NULL)) STORED,
    ADD COLUMN last_login_at bigint NULL,
    ADD CONSTRAINT chk_account_role CHECK (account_role IN ('USER', 'ADMIN', 'OWNER')),
    ADD CONSTRAINT chk_enabled_staff CHECK (account_role = 'USER' OR enabled = TRUE),
    ADD UNIQUE INDEX uq_owner (owner_slot),
    ADD INDEX idx_user_signup (created_at, id);

CREATE TABLE owner_setup (
    slot tinyint PRIMARY KEY CHECK (slot = 1),
    user_id varchar(36) NOT NULL,
    proof_digest binary(32) NOT NULL,
    expires_at bigint NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Only registrations created in the admin panel participate in SSO. Old configuration rows stay inert.
CREATE TABLE managed_applications (
    registered_id varchar(100) PRIMARY KEY,
    website varchar(1000) NOT NULL,
    logo mediumtext,
    enabled boolean NOT NULL DEFAULT true,
    registered_by varchar(36) NOT NULL,
    created_at bigint NOT NULL,
    updated_at bigint NOT NULL,
    revision bigint NOT NULL DEFAULT 1,
    FOREIGN KEY (registered_id) REFERENCES oauth2_registered_client(id),
    FOREIGN KEY (registered_by) REFERENCES users(id),
    INDEX idx_application_created (created_at, registered_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- No credentials, raw request bodies, cookies, callback parameters or arbitrary payloads.
CREATE TABLE activity_events (
    id bigint AUTO_INCREMENT PRIMARY KEY,
    occurred_at bigint NOT NULL,
    event_type varchar(48) NOT NULL,
    actor_id varchar(36),
    target_id varchar(36),
    client_id varchar(64),
    method varchar(24),
    INDEX idx_event_time (occurred_at),
    INDEX idx_event_actor (actor_id, id),
    INDEX idx_event_target (target_id, id),
    INDEX idx_event_type (event_type, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
CREATE INDEX idx_auth_client ON oauth2_authorization (registered_client_id);
CREATE INDEX idx_auth_subject ON oauth2_authorization (principal_name);
CREATE INDEX idx_request_client ON authorization_requests (client_id);
