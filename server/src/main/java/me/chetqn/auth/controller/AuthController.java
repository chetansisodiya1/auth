package me.chetqn.auth.controller;

import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.dto.Responses.Session;
import me.chetqn.auth.service.AccountService;
import me.chetqn.auth.service.LoginService;
import me.chetqn.auth.service.RegistrationService;
import me.chetqn.auth.service.SessionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final SessionService sessions;
    private final RegistrationService registration;
    private final LoginService login;
    private final AccountService accounts;

    public AuthController(SessionService sessions, RegistrationService registration,
                          LoginService login, AccountService accounts) {
        this.sessions = sessions;
        this.registration = registration;
        this.login = login;
        this.accounts = accounts;
    }

    @GetMapping("/session")
    Session session(HttpServletRequest request, HttpServletResponse response) {
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/register")
    Session register(@Valid @RequestBody Requests.Register form, HttpServletRequest request, HttpServletResponse response) {
        sessions.startRegistration(request.getSession(), registration.register(form));
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/resend")
    Session resend(HttpServletRequest request, HttpServletResponse response) {
        registration.resend(sessions.emailChallenge(request.getSession()));
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/verify-email")
    Session verify(@Valid @RequestBody Requests.Code form, HttpServletRequest request, HttpServletResponse response) {
        var user = registration.verify(sessions.emailChallenge(request.getSession()), form.code());
        sessions.signIn(user, "email", request, response);
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/login")
    Session login(@Valid @RequestBody Requests.Login form, HttpServletRequest request, HttpServletResponse response) {
        sessions.begin(login.login(form), "email", request, response);
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/two-factor")
    Session twoFactor(@Valid @RequestBody Requests.Verification form, HttpServletRequest request,
                      HttpServletResponse response) {
        var user = login.verify(sessions.factorChallenge(request.getSession()), form);
        sessions.completeFactor(user, request, response);
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/forgot-password")
    Map<String, String> forgot(@Valid @RequestBody Requests.Forgot form) {
        accounts.forgot(form.email());
        return Map.of();
    }

    @PostMapping("/auth/reset-password")
    Session reset(@Valid @RequestBody Requests.Reset form, HttpServletRequest request, HttpServletResponse response) {
        accounts.reset(form);
        sessions.signOut(request);
        return sessions.snapshot(request, response);
    }

    @PostMapping("/auth/logout")
    Session logout(HttpServletRequest request, HttpServletResponse response) {
        sessions.signOut(request);
        return sessions.snapshot(request, response);
    }
}
