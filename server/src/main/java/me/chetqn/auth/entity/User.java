package me.chetqn.auth.entity;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
public class User {
    public enum Role { USER, ADMIN }

    @Id
    @Column(length = 36)
    private String id;

    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(nullable = false, length = 80)
    private String fullName;

    private String passwordHash;
    private Instant passwordChangedAt;

    @Column(columnDefinition = "mediumtext")
    private String avatar;

    private Instant createdAt;
    private long securityVersion;
    private boolean enabled;
    @Column(length = 8, nullable = false)
    private String accountRole = Role.USER.name();

    protected User() {}

    public User(String email, String name, String passwordHash, Instant createdAt) {
        this.id = UUID.randomUUID().toString();
        this.email = email;
        this.fullName = name;
        this.passwordHash = passwordHash;
        this.passwordChangedAt = passwordHash == null ? null : createdAt;
        this.createdAt = createdAt;
        this.enabled = true;
    }

    public String id() { return id; }
    public String email() { return email; }
    public String name() { return fullName; }
    public String passwordHash() { return passwordHash; }
    public Instant passwordChangedAt() { return passwordChangedAt; }
    public String avatar() { return avatar; }
    public long securityVersion() { return securityVersion; }
    public boolean enabled() { return enabled; }
    public Role role() { return Role.valueOf(accountRole); }

    public void changeRole(Role role) {
        accountRole = role.name();
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public void editProfile(String name, String avatar) {
        this.fullName = name;
        this.avatar = avatar;
    }

    public void setPassword(String hash, Instant now) {
        this.passwordHash = hash;
        this.passwordChangedAt = now;
    }

    public void revokeSessions() {
        securityVersion++;
    }
}
