package me.chetqn.auth.security;

import java.util.Base64;

import me.chetqn.auth.config.AuthProperties;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class SecretsTest {
    @Test
    void ciphertextIsRandomizedAndBoundToItsAccount() {
        var config = mock(AuthProperties.class);
        when(config.masterKey()).thenReturn(Base64.getEncoder().encodeToString(new byte[32]));
        var secrets = new Secrets(config);
        byte[] key = secrets.bytes(20);
        byte[] sealed = secrets.encrypt("account-a", key);
        assertThat(sealed).isNotEqualTo(secrets.encrypt("account-a", key));
        assertThat(secrets.decrypt("account-a", sealed)).isEqualTo(key);
        assertThatThrownBy(() -> secrets.decrypt("account-b", sealed)).isInstanceOf(IllegalStateException.class);
        sealed[15] ^= 1;
        assertThatThrownBy(() -> secrets.decrypt("account-a", sealed)).isInstanceOf(IllegalStateException.class);
        assertThat(secrets.digest("email", "091234")).isNotEqualTo(secrets.digest("reset", "091234"));
    }
}
