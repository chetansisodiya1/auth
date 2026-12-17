package me.chetqn.auth.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import me.chetqn.auth.config.AuthProperties;
import org.springframework.stereotype.Component;

@Component
public class Secrets {
    private final SecureRandom random = new SecureRandom();
    private final SecretKeySpec digestKey;
    private final SecretKeySpec encryptionKey;

    public Secrets(AuthProperties properties) {
        byte[] key = Base64.getDecoder().decode(properties.masterKey());
        if (key.length != 32) throw new IllegalArgumentException("AUTH_MASTER_KEY must be 32 base64-encoded bytes");
        var master = new SecretKeySpec(key, "HmacSHA256");
        digestKey = new SecretKeySpec(hmac(master, "chetqn/digest/v1"), "HmacSHA256");
        encryptionKey = new SecretKeySpec(hmac(master, "chetqn/secret/v1"), "AES");
    }

    public byte[] bytes(int length) {
        byte[] bytes = new byte[length];
        random.nextBytes(bytes);
        return bytes;
    }

    public String token() {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes(32));
    }

    public String emailCode() {
        return String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
    }

    public byte[] digest(String context, String value) {
        return hmac(digestKey, context + ":" + value);
    }

    private static byte[] hmac(SecretKeySpec key, String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
        }
        catch (GeneralSecurityException ex) {
            throw new IllegalStateException(ex);
        }
    }

    public byte[] encrypt(String context, byte[] secret) {
        byte[] iv = bytes(12);
        byte[] ciphertext = crypt(Cipher.ENCRYPT_MODE, context, iv, secret);
        return ByteBuffer.allocate(iv.length + ciphertext.length).put(iv).put(ciphertext).array();
    }

    public byte[] decrypt(String context, byte[] encrypted) {
        var buffer = ByteBuffer.wrap(encrypted);
        byte[] iv = new byte[12];
        buffer.get(iv);
        byte[] ciphertext = new byte[buffer.remaining()];
        buffer.get(ciphertext);
        return crypt(Cipher.DECRYPT_MODE, context, iv, ciphertext);
    }

    private byte[] crypt(int mode, String context, byte[] iv, byte[] input) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, encryptionKey, new GCMParameterSpec(128, iv));
            cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(input);
        }
        catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Invalid protected value", ex);
        }
    }
}
