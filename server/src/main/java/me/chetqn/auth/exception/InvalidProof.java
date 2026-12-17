package me.chetqn.auth.exception;

// A rejected proof must still commit its failed-attempt counter.
public final class InvalidProof extends ApiException {
    public InvalidProof(String message) {
        super(400, message);
    }
}
