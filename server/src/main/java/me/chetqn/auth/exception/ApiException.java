package me.chetqn.auth.exception;

public class ApiException extends RuntimeException {
    private final int status;

    public ApiException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int status() { return status; }

    public static ApiException expired() {
        return new ApiException(410, "This verification has expired. Please start again.");
    }

    public static ApiException unauthorized() {
        return new ApiException(401, "Please sign in again.");
    }

    public static ApiException limited() {
        return new ApiException(429, "Too many attempts. Please wait before trying again.");
    }
}
