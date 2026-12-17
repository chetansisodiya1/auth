package me.chetqn.auth.dto;

import java.util.Locale;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class Requests {
    private Requests() {}

    public record Register(@NotBlank @Size(max = 80) String name,
                           @NotBlank @Email @Size(max = 254) String email,
                           @NotNull @Size(min = 12, max = 128) String password) {
        public Register {
            name = name == null ? null : name.strip();
            email = normalize(email);
        }
    }

    public record Login(@NotBlank @Email @Size(max = 254) String email,
                        @NotNull @Size(min = 1, max = 128) String password) {
        public Login { email = normalize(email); }
    }

    public record Forgot(@NotBlank @Email @Size(max = 254) String email) {
        public Forgot { email = normalize(email); }
    }

    public record Reset(@NotNull @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
                        @NotNull @Size(min = 12, max = 128) String password) {}

    public record Password(@NotNull @Size(max = 128) String currentPassword,
                           @NotNull @Size(min = 12, max = 128) String password) {}

    public record Code(@NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

    public record AdminClaim(@NotNull @Pattern(regexp = "[a-f0-9]{64}") String key,
                             @NotNull @Pattern(regexp = "[0-9]{6}") String code) {}

    public record LinkProvider(@NotNull @Pattern(regexp = "google|github") String provider) {}

    public record LinkDecision(@NotNull @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
                               @NotNull Boolean confirm) {}

    public record Verification(@NotNull @Pattern(regexp = "authenticator|recovery") String method,
                               @NotNull @Pattern(regexp = "[0-9]{6}|[A-Z0-9]{12}") String code) {}

    public record Profile(@NotBlank @Size(max = 80) String name, @Size(max = 200000) String avatar) {
        public Profile { name = name == null ? null : name.strip(); }
    }

    public static String normalize(String email) {
        return email == null ? null : email.strip().toLowerCase(Locale.ROOT);
    }
}
