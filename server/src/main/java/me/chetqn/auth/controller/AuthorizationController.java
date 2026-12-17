package me.chetqn.auth.controller;

import java.net.URI;

import jakarta.servlet.http.HttpServletRequest;
import me.chetqn.auth.service.AuthorizationService;
import me.chetqn.auth.service.SessionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AuthorizationController {
    private final AuthorizationService authorizations;
    private final SessionService sessions;

    public AuthorizationController(AuthorizationService authorizations, SessionService sessions) {
        this.authorizations = authorizations;
        this.sessions = sessions;
    }

    @GetMapping("/oauth2/continue")
    ResponseEntity<Void> resume(@RequestParam(required = false) String flow, HttpServletRequest request) {
        sessions.member(request.getSession());
        return ResponseEntity.status(302).location(URI.create(authorizations.resume(request.getSession(), flow))).build();
    }
}
