package me.chetqn.auth;

import java.sql.DriverManager;
import java.sql.SQLException;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.mysql.MySQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RoleMigrationIT {
    @Test
    void upgradePreservesTheSameAccountsAndInvalidatesOldSetupKeys() throws Exception {
        try (var mysql = new MySQLContainer("mysql:9.7.0")) {
            mysql.start();
            var url = mysql.getJdbcUrl();
            var username = mysql.getUsername();
            var password = mysql.getPassword();
            Flyway.configure().dataSource(url, username, password).target("4").load().migrate();
            try (var connection = DriverManager.getConnection(url, username, password);
                 var sql = connection.createStatement()) {
                sql.executeUpdate("""
                    INSERT INTO users (id, email, full_name, created_at, account_role) VALUES
                    ('a', 'a@example.test', 'A', UTC_TIMESTAMP(), 'OWNER'),
                    ('b', 'b@example.test', 'B', UTC_TIMESTAMP(), 'ADMIN'),
                    ('c', 'c@example.test', 'C', UTC_TIMESTAMP(), 'USER')
                    """);
                sql.executeUpdate("INSERT INTO social_accounts VALUES ('github', '1', 'a'), ('google', '2', 'a')");
                sql.executeUpdate("INSERT INTO two_factor_credentials VALUES ('a', RANDOM_BYTES(48), 1)");
                sql.executeUpdate("INSERT INTO recovery_codes VALUES ('a', RANDOM_BYTES(32))");
                sql.executeUpdate("INSERT INTO owner_setup VALUES (1,'c',RANDOM_BYTES(32),9999999999999)");
                var flyway = Flyway.configure().dataSource(url, username, password).load();
                flyway.migrate();
                assertThat(flyway.migrate().migrationsExecuted).isZero();
                try (var result = sql.executeQuery("""
                        SELECT GROUP_CONCAT(CONCAT(id, ':', account_role, ':', security_version) ORDER BY id),
                               (SELECT COUNT(*) FROM admin_setup),
                               (SELECT COUNT(*) FROM social_accounts WHERE user_id = 'a'),
                               (SELECT COUNT(*) FROM two_factor_credentials WHERE user_id = 'a'),
                               (SELECT COUNT(*) FROM recovery_codes WHERE user_id = 'a') FROM users
                        """)) {
                    assertThat(result.next()).isTrue();
                    assertThat(result.getString(1)).isEqualTo("a:ADMIN:1,b:ADMIN:1,c:USER:0");
                    assertThat(result.getInt(2)).isZero();
                    assertThat(result.getInt(3)).isEqualTo(2);
                    assertThat(result.getInt(4)).isOne();
                    assertThat(result.getInt(5)).isOne();
                }
                assertThatThrownBy(() -> sql.executeUpdate("UPDATE users SET account_role='OWNER' WHERE id='c'"))
                        .isInstanceOf(SQLException.class).hasMessageContaining("chk_two_roles");
            }
        }
    }
}
