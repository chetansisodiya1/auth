package me.chetqn.auth.dto;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import me.chetqn.auth.entity.User;

public final class Responses {
    private Responses() {}

    public record Session(String csrfToken, Account user, Challenge challenge,
                          @JsonInclude(JsonInclude.Include.NON_NULL) Application application,
                          boolean continueAuthorization) {}

    public record Application(String id, String name, String icon,
                              @JsonInclude(JsonInclude.Include.NON_NULL) String logo) {}

    public record Account(String name, String email, String avatar, Instant passwordChangedAt,
                          boolean twoFactor, int recoveryCodesRemaining, SignIn lastSignIn,
                          List<Provider> providers, @JsonInclude(JsonInclude.Include.NON_NULL) PendingLink pendingLink,
                          String id, User.Role role, boolean adminSetup, Long adminUntil) {}

    public record Provider(String id, boolean linked) {}

    public record ProviderRedirect(String authorizationUrl) {}

    public record PendingLink(String provider, String token) {}

    public record SignIn(String device, Instant at) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Challenge(String step, String name, String email, Long resendAt, Long expiresAt) {}

    public record Setup(String secret, String uri) {}

    public record Codes(Session session, List<String> codes) {}

    public record Error(String message) {}
}
