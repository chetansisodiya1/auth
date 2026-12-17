-- Opaque identifiers and verification values are case sensitive. Application timestamps use UTC.
CREATE TABLE users (
    id varchar(36) PRIMARY KEY,
    email varchar(254) NOT NULL UNIQUE,
    full_name varchar(80) NOT NULL,
    password_hash varchar(255),
    password_changed_at datetime(6),
    avatar mediumtext,
    created_at datetime(6) NOT NULL,
    security_version bigint NOT NULL DEFAULT 0,
    enabled boolean NOT NULL DEFAULT true
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Keep pending registrations separate so an unverified signup cannot reserve an email.
CREATE TABLE email_verifications (
    id varchar(64) PRIMARY KEY,
    email varchar(254) NOT NULL,
    full_name varchar(80) NOT NULL,
    password_hash varchar(255) NOT NULL,
    code_digest binary(32) NOT NULL,
    attempts tinyint unsigned NOT NULL DEFAULT 0,
    resend_at bigint NOT NULL,
    expires_at bigint NOT NULL,
    INDEX (email), INDEX (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE social_accounts (
    provider varchar(16) NOT NULL,
    subject varchar(255) NOT NULL,
    user_id varchar(36) NOT NULL,
    PRIMARY KEY (provider, subject),
    UNIQUE (user_id, provider),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE password_reset_tokens (
    user_id varchar(36) PRIMARY KEY,
    token_digest binary(32) NOT NULL UNIQUE,
    expires_at bigint NOT NULL,
    INDEX (expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE two_factor_credentials (
    user_id varchar(36) PRIMARY KEY,
    encrypted_secret varbinary(128) NOT NULL,
    last_step bigint NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE recovery_codes (
    user_id varchar(36) NOT NULL,
    code_digest binary(32) NOT NULL,
    PRIMARY KEY (user_id, code_digest),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE login_challenges (
    id varchar(64) PRIMARY KEY,
    user_id varchar(36) NOT NULL,
    security_version bigint NOT NULL,
    attempts tinyint unsigned NOT NULL DEFAULT 0,
    expires_at bigint NOT NULL,
    INDEX (expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE authorization_requests (
    id varchar(64) PRIMARY KEY,
    browser_digest binary(32) NOT NULL,
    client_id varchar(100) NOT NULL,
    request_query text NOT NULL,
    expires_at bigint NOT NULL,
    INDEX (expires_at), INDEX (browser_digest)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
