package me.chetqn.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.service.AccountService;
import me.chetqn.auth.service.AdminAccess;
import me.chetqn.auth.service.ProviderLinkService;
import me.chetqn.auth.service.SessionService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final AccountService accounts;
    private final SessionService sessions;
    private final ProviderLinkService links;
    private final AdminAccess admin;

    public AccountController(AccountService accounts, SessionService sessions, ProviderLinkService links,
                             AdminAccess admin) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.links = links;
        this.admin = admin;
    }

    @PostMapping("/admin/claim")
    Responses.Session claim(@Valid @RequestBody Requests.AdminClaim input, HttpServletRequest req, HttpServletResponse res) {
        long version = admin.claim(sessions.member(req.getSession()), input);
        return elevate(req, res, version);
    }

    @PostMapping("/admin/unlock")
    Responses.Session unlock(@Valid @RequestBody Requests.Code input, HttpServletRequest req, HttpServletResponse res) {
        var member = sessions.member(req.getSession());
        admin.unlock(member, input.code());
        return elevate(req, res, member.version());
    }

    private Responses.Session elevate(HttpServletRequest req, HttpServletResponse res, long version) {
        sessions.keepCurrent(req, res, version);
        admin.elevate(req.getSession(), sessions.member(req.getSession()));
        return sessions.snapshot(req, res);
    }

    @PostMapping("/admin/lock")
    Responses.Session lock(HttpServletRequest req, HttpServletResponse res) {
        admin.lock(req.getSession());
        return sessions.snapshot(req, res);
    }

    @PostMapping("/providers/start")
    Responses.ProviderRedirect startLink(@Valid @RequestBody Requests.LinkProvider input, HttpServletRequest req) {
        return links.start(sessions.member(req.getSession()), input.provider(), req);
    }

    @PostMapping("/providers/finish")
    Responses.Session finishLink(@Valid @RequestBody Requests.LinkDecision input, HttpServletRequest req,
                                 HttpServletResponse res) {
        long version = links.finish(sessions.member(req.getSession()), req.getSession(), input);
        if (input.confirm()) sessions.keepCurrent(req, res, version);
        return sessions.snapshot(req, res);
    }

    @PostMapping("/profile")
    Responses.Session profile(@Valid @RequestBody Requests.Profile form, HttpServletRequest req, HttpServletResponse res) {
        accounts.profile(sessions.member(req.getSession()), form);
        return sessions.snapshot(req, res);
    }

    @PostMapping("/password")
    Responses.Session password(@Valid @RequestBody Requests.Password form, HttpServletRequest req, HttpServletResponse res) {
        long version = accounts.password(sessions.member(req.getSession()), form);
        sessions.keepCurrent(req, res, version);
        return sessions.snapshot(req, res);
    }

    @PostMapping("/two-factor/setup")
    Responses.Setup setup(HttpServletRequest req) {
        return accounts.setup(sessions.member(req.getSession()), req.getSession());
    }

    @PostMapping("/two-factor/enable")
    Responses.Codes enable(@Valid @RequestBody Requests.Code form, HttpServletRequest req, HttpServletResponse res) {
        var change = accounts.enable(sessions.member(req.getSession()), req.getSession(), form.code());
        sessions.keepCurrent(req, res, change.version());
        return new Responses.Codes(sessions.snapshot(req, res), change.codes());
    }

    @PostMapping("/two-factor/disable")
    Responses.Session disable(@Valid @RequestBody Requests.Verification form, HttpServletRequest req, HttpServletResponse res) {
        long version = accounts.disable(sessions.member(req.getSession()), form);
        sessions.keepCurrent(req, res, version);
        return sessions.snapshot(req, res);
    }

    @PostMapping("/recovery-codes")
    Responses.Codes codes(@Valid @RequestBody Requests.Verification form, HttpServletRequest req, HttpServletResponse res) {
        var codes = accounts.codes(sessions.member(req.getSession()), form);
        return new Responses.Codes(sessions.snapshot(req, res), codes);
    }

    @PostMapping("/logout-all")
    Responses.Session logoutAll(HttpServletRequest req, HttpServletResponse res) {
        accounts.logoutAll(sessions.member(req.getSession()));
        sessions.signOut(req);
        return sessions.snapshot(req, res);
    }
}
