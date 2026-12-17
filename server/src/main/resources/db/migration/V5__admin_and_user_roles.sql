-- Keep V4's checksum and all existing accounts. Setup proofs issued before this upgrade expire.
ALTER TABLE owner_setup RENAME TO admin_setup;
DELETE FROM admin_setup;

-- A fresh login is required for everyone whose administrative permissions change.
UPDATE users SET account_role = 'ADMIN', security_version = security_version + 1
WHERE account_role IN ('OWNER', 'ADMIN');

ALTER TABLE users
    DROP CHECK chk_account_role,
    DROP INDEX uq_owner,
    DROP COLUMN owner_slot,
    ADD CONSTRAINT chk_two_roles CHECK (account_role IN ('USER', 'ADMIN')),
    ADD INDEX idx_account_role (account_role);
