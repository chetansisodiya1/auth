package me.chetqn.auth.exception;

import me.chetqn.auth.dto.Responses;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    ResponseEntity<Responses.Error> api(ApiException error) {
        return error(error.status(), error.getMessage());
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    ResponseEntity<Responses.Error> invalid() {
        return error(400, "Check the fields and try again.");
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<Responses.Error> conflict() {
        return error(409, "This request could not be completed. Try signing in again.");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Responses.Error> unexpected(Exception ex) {
        if (ex instanceof org.springframework.web.ErrorResponse error && error.getStatusCode().is4xxClientError()) {
            return error(error.getStatusCode().value(), "Invalid request.");
        }
        // Validation exceptions and JDBC messages can contain credentials or personal data.
        log.error("Request failed ({})", ex.getClass().getSimpleName());
        return error(500, "The sign-in service is unavailable. Please try again.");
    }

    private ResponseEntity<Responses.Error> error(int status, String message) {
        return ResponseEntity.status(status).body(new Responses.Error(message));
    }
}
