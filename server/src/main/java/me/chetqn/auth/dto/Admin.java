package me.chetqn.auth.dto;

import java.time.Instant;
import java.util.List;
import java.util.Set;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import me.chetqn.auth.entity.User.Role;

public final class Admin {
    private Admin() {}

    public record Page<T>(List<T> items, long total, int page, int pageSize) {}

    public record Counts(long users, long today, long sessions, long applications, long blocked,
                         long google, long github, long twoFactor) {}

    public record Day(String date, long registrations) {}

    public record Overview(Counts counts, List<Day> growth, List<Event> recent, String issuer,
                           boolean localMail, boolean google, boolean github) {}

    public record Person(String id, String name, String email, Role role, boolean enabled,
                         Instant createdAt, Long lastLoginAt, boolean twoFactor, long sessions,
                         boolean password, boolean google, boolean github) {}

    public record LoginSession(String id, String userId, String name, String email, Role role,
                               String device, long startedAt, long lastAccessAt, boolean current) {}

    public record Event(long id, long at, String type, String actor, String target, String clientId, String method) {}

    public enum UserAction { BLOCK, UNBLOCK, SIGN_OUT, PROMOTE, DEMOTE }

    public record UserChange(@NotNull UserAction action,
                             @NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

    public record Application(String id, String name, String website, String callback, String logo, Set<String> scopes,
                              boolean enabled, long createdAt, long updatedAt, long revision) {}

    public record AppForm(@NotBlank @Size(max = 64) String name,
                          @NotBlank @Size(max = 1000) String website,
                          @NotBlank @Size(max = 1000) String callback,
                          @Size(max = 200000) String logo,
                          @NotNull @Size(min = 1, max = 3) Set<@NotNull String> scopes,
                          @Positive Long revision, @NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

    public enum AppAction { ENABLE, DISABLE, ROTATE }

    public record AppChange(@NotNull AppAction action, @Positive long revision,
                            @NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

    // Never return a hash or a previously issued secret.
    public record AppResult(Application application, @JsonInclude(JsonInclude.Include.NON_NULL) String secret) {}

    public record Done(boolean success) {}
}
