package me.chetqn.auth;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.util.Base64;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.mysql.MySQLContainer;

final class TestDatabase implements AutoCloseable {
    private final MySQLContainer mysql = new MySQLContainer("mysql:9.7.0");
    private Path key;

    void configure(DynamicPropertyRegistry registry) throws Exception {
        mysql.start();
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        key = Files.createTempFile("chetqn-test", ".pem");
        Files.writeString(key, Base64.getEncoder().encodeToString(generator.generateKeyPair().getPrivate().getEncoded()));
        registry.add("spring.datasource.url", () -> mysql.getJdbcUrl()
                + (mysql.getJdbcUrl().contains("?") ? "&" : "?")
                + "connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&allowPublicKeyRetrieval=true");
        registry.add("spring.datasource.username", mysql::getUsername);
        registry.add("spring.datasource.password", mysql::getPassword);
        registry.add("auth.master-key", () -> Base64.getEncoder().encodeToString(new byte[32]));
        registry.add("auth.signing-key", () -> key.toUri().toString());
        registry.add("auth.origin", () -> "http://localhost:5173");
    }

    @Override
    public void close() throws Exception {
        mysql.stop();
        if (key != null) Files.deleteIfExists(key);
    }
}
