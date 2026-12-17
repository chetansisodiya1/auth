package me.chetqn.auth.security;

public final class TestCodes {
    private TestCodes() {}

    public static String at(byte[] secret, long seconds) {
        return Totp.code(secret, seconds / 30);
    }
}
