package me.chetqn.auth.service;

import java.io.Serializable;
import java.time.Clock;
import java.util.List;
import java.util.Optional;

import jakarta.validation.Validator;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.repository.UserRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SocialLoginService {
    private final UserRepository users;
    private final LoginService logins;
    private final JdbcClient db;
    private final Validator validator;
    private final Clock clock;
    private final ActivityService activity;

    public SocialLoginService(UserRepository users, LoginService logins, JdbcClient db, Validator validator, Clock clock, ActivityService activity) {
        this.users = users;
        this.logins = logins;
        this.db = db;
        this.validator = validator;
        this.clock = clock;
        this.activity = activity;
    }

    @Transactional
    public LoginService.Result signIn(OAuth2AuthenticationToken token) {
        Identity identity = verifiedIdentity(token);
        var linkedId = linkedUserId(identity);
        if (linkedId.isPresent()) {
            return logins.begin(users.findById(linkedId.get()).orElseThrow(ApiException::unauthorized));
        }

        // A verified provider email alone is never enough to take over a pre-existing account.
        String email = identity.email();
        if (users.existsByEmail(email)) throw new ApiException(409, "Use the original sign-in method.");
        String name = token.getPrincipal().getAttribute("name");
        if (name == null || name.isBlank()) name = email.substring(0, email.indexOf('@'));
        name = name.strip();
        if (name.length() > 80) name = name.substring(0, 80);
        var user = users.saveAndFlush(new User(email, name, null, clock.instant()));
        insert(user.id(), identity);
        activity.record("REGISTERED", user.id(), null, null, identity.provider());
        return logins.begin(user);
    }

    record Identity(String provider, String subject, String email) implements Serializable {}

    Identity verifiedIdentity(OAuth2AuthenticationToken token) {
        String provider = token.getAuthorizedClientRegistrationId();
        var profile = token.getPrincipal();
        String subject;
        String address;
        if ("google".equals(provider) && profile instanceof OidcUser google
                && Boolean.TRUE.equals(google.getEmailVerified())) {
            subject = google.getSubject();
            address = google.getEmail();
        }
        else if ("github".equals(provider) && profile.getAttribute("id") instanceof Number githubId) {
            subject = githubId.toString();
            address = profile.getAttribute("verified_primary_email");
        }
        else {
            throw ApiException.unauthorized();
        }
        String email = Requests.normalize(address);
        if (subject == null || subject.isBlank() || subject.length() > 255
                || !validator.validate(new Requests.Forgot(email)).isEmpty()) {
            throw ApiException.unauthorized();
        }
        return new Identity(provider, subject, email);
    }

    private Optional<String> linkedUserId(Identity identity) {
        return db.sql("SELECT user_id FROM social_accounts WHERE provider = ? AND subject = ?")
                .params(identity.provider(), identity.subject()).query(String.class).optional();
    }

    List<String> linkedProviders(String userId) {
        return db.sql("SELECT provider FROM social_accounts WHERE user_id = ?")
                .param(userId).query(String.class).list();
    }

    Identity verifyLink(String userId, long version, OAuth2AuthenticationToken token) {
        Identity identity = verifiedIdentity(token);
        var user = users.findById(userId).filter(u -> u.enabled() && u.securityVersion() == version)
                .orElseThrow(ApiException::expired);
        checkLink(user, identity);
        return identity;
    }

    void checkLink(User user, Identity identity) {
        if (!user.email().equals(identity.email())) {
            throw new ApiException(400, "Choose a provider account with the same verified email as your account.");
        }
        if (linkedUserId(identity).isPresent() || linkedProviders(user.id()).contains(identity.provider())) {
            throw new ApiException(409, "This sign-in method is already linked.");
        }
    }

    void insert(String userId, Identity identity) {
        db.sql("INSERT INTO social_accounts (provider, subject, user_id) VALUES (?, ?, ?)")
                .params(identity.provider(), identity.subject(), userId).update();
    }
}
