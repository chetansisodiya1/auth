package me.chetqn.auth.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import me.chetqn.auth.exception.InvalidProof;

// RFC 6238. The counter is persisted so a valid code can only be consumed once.
public final class Totp {
    private Totp() {}

    public static long verify(byte[] key, String proof, long epochSeconds, long lastStep) {
        long step = epochSeconds / 30;
        for (long candidate = step - 1; candidate <= step + 1; candidate++) {
            if (candidate > lastStep && MessageDigest.isEqual(code(key, candidate).getBytes(StandardCharsets.US_ASCII),
                    proof.getBytes(StandardCharsets.US_ASCII))) {
                return candidate;
            }
        }
        throw new InvalidProof("Use a new code from your authenticator or an unused recovery code.");
    }

    static String code(byte[] key, long step) {
        try {
            var mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
            int offset = hash[hash.length - 1] & 15;
            int value = ByteBuffer.wrap(hash).getInt(offset) & 0x7fffffff;
            return String.format(Locale.ROOT, "%06d", value % 1_000_000);
        }
        catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
