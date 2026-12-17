-- The MySQL image creates this account on first initialization with all schema grants.
-- Keep only the data operations and DDL used by the application and Flyway migrations.
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'chetqn_user'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
    ON `chetqn\_auth`.* TO 'chetqn_user'@'%';
-- V5 renames this one historical table. MySQL requires DROP on the source name.
GRANT CREATE, DROP ON chetqn_auth.owner_setup TO 'chetqn_user'@'%';
