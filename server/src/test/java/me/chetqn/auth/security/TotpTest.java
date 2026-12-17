package me.chetqn.auth.security;

import java.nio.charset.StandardCharsets;

import me.chetqn.auth.exception.InvalidProof;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class TotpTest {
    private static final byte[] KEY = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);

    @Test
    void usesTheSixDigitSuffixOfRfc6238Vectors() {
        assertThat(Totp.code(KEY, 59L / 30)).isEqualTo("287082");
        assertThat(Totp.code(KEY, 1111111109L / 30)).isEqualTo("081804");
        assertThat(Totp.code(KEY, 1234567890L / 30)).isEqualTo("005924");
    }

    @Test
    void acceptsOneClockStepOfDriftButRejectsReplayAndOlderCodes() {
        String code = Totp.code(KEY, 100);
        assertThat(Totp.verify(KEY, code, 101 * 30, -1)).isEqualTo(100);
        assertThatThrownBy(() -> Totp.verify(KEY, code, 100 * 30, 100)).isInstanceOf(InvalidProof.class);
        assertThatThrownBy(() -> Totp.verify(KEY, code, 102 * 30, -1)).isInstanceOf(InvalidProof.class);
    }
}
