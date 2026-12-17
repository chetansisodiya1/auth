package me.chetqn.auth.service;

import java.io.Serializable;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;

import jakarta.servlet.http.HttpSession;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.exception.InvalidProof;
import me.chetqn.auth.security.Secrets;
import me.chetqn.auth.security.Totp;
import org.apache.commons.codec.binary.Base32;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TwoFactorService {
    private static final String ENROLLMENT = "factor.enrollment";
    private static final Base32 BASE32 = Base32.builder().get();
    private final Secrets secrets;
    private final JdbcClient db;
    private final AuthProperties config;
    private final Clock clock;

    public TwoFactorService(Secrets secrets, JdbcClient db, AuthProperties config, Clock clock) {
        this.secrets = secrets;
        this.db = db;
        this.config = config;
        this.clock = clock;
    }

    public boolean enabled(String id) {
        return db.sql("SELECT EXISTS(SELECT 1 FROM two_factor_credentials WHERE user_id = ?)")
                .param(id).query(Boolean.class).single();
    }

    public int remaining(String id) {
        return db.sql("SELECT COUNT(*) FROM recovery_codes WHERE user_id = ?").param(id).query(Integer.class).single();
    }

    public Responses.Setup setup(HttpSession session, String id, String email) {
        if (enabled(id)) throw new ApiException(400, "Two-step verification is already on.");
        byte[] key = secrets.bytes(20);
        String secret = BASE32.encodeToString(key);
        session.setAttribute(ENROLLMENT, new Enrollment(id, secrets.encrypt("totp:" + id, key),
                clock.millis() + config.challengeLifetime().toMillis()));
        String label = URLEncoder.encode(email, StandardCharsets.UTF_8);
        return new Responses.Setup(secret, "otpauth://totp/Chetqn%20Auth:" + label + "?secret=" + secret
                + "&issuer=Chetqn%20Auth&algorithm=SHA1&digits=6&period=30");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public List<String> enable(HttpSession session, String id, String code) {
        if (!(session.getAttribute(ENROLLMENT) instanceof Enrollment setup) || !setup.id().equals(id)
                || setup.expiresAt() <= clock.millis() || enabled(id)) {
            throw new ApiException(410, "Start authenticator setup again.");
        }
        long step = Totp.verify(secrets.decrypt("totp:" + id, setup.encrypted()), code, clock.instant().getEpochSecond(), -1);
        db.sql("INSERT INTO two_factor_credentials (user_id, encrypted_secret, last_step) VALUES (?, ?, ?)")
                .params(id, setup.encrypted(), step).update();
        session.removeAttribute(ENROLLMENT);
        return regenerate(id);
    }

    @Transactional(propagation = Propagation.MANDATORY, noRollbackFor = InvalidProof.class)
    public void verify(String id, Requests.Verification proof) {
        if ("recovery".equals(proof.method())) {
            int deleted = db.sql("DELETE FROM recovery_codes WHERE user_id = ? AND code_digest = ?")
                    .params(id, secrets.digest("recovery:" + id, proof.code())).update();
            if (deleted != 1) throw new InvalidProof("This recovery code is invalid or has already been used.");
            return;
        }
        Credential credential = db.sql("""
                SELECT encrypted_secret, last_step FROM two_factor_credentials WHERE user_id = ? FOR UPDATE
                """).param(id).query((rs, row) -> new Credential(rs.getBytes(1), rs.getLong(2)))
                .optional().orElseThrow(ApiException::expired);
        long step = Totp.verify(secrets.decrypt("totp:" + id, credential.encrypted()), proof.code(),
                clock.instant().getEpochSecond(), credential.step());
        db.sql("UPDATE two_factor_credentials SET last_step = ? WHERE user_id = ?").params(step, id).update();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public List<String> regenerate(String id) {
        db.sql("DELETE FROM recovery_codes WHERE user_id = ?").param(id).update();
        List<String> codes = new ArrayList<>(8);
        for (int i = 0; i < 8; i++) {
            String code = BASE32.encodeToString(secrets.bytes(8)).substring(0, 12);
            db.sql("INSERT INTO recovery_codes (user_id, code_digest) VALUES (?, ?)")
                    .params(id, secrets.digest("recovery:" + id, code)).update();
            codes.add(code.substring(0, 4) + "-" + code.substring(4, 8) + "-" + code.substring(8));
        }
        return List.copyOf(codes);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void disable(String id) {
        db.sql("DELETE FROM recovery_codes WHERE user_id = ?").param(id).update();
        db.sql("DELETE FROM two_factor_credentials WHERE user_id = ?").param(id).update();
    }

    private record Enrollment(String id, byte[] encrypted, long expiresAt) implements Serializable {}
    private record Credential(byte[] encrypted, long step) {}
}
