package me.chetqn.auth.controller;

import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import me.chetqn.auth.dto.Admin;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.service.AdminDirectory;
import me.chetqn.auth.service.AdminUsers;
import me.chetqn.auth.service.ApplicationService;
import me.chetqn.auth.service.SessionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final SessionService sessions;
    private final AdminDirectory directory;
    private final AdminUsers users;
    private final ApplicationService applications;

    public AdminController(SessionService sessions, AdminDirectory directory, AdminUsers users,
                           ApplicationService applications) {
        this.sessions = sessions;
        this.directory = directory;
        this.users = users;
        this.applications = applications;
    }

    @GetMapping("/overview")
    Admin.Overview overview() {
        return directory.overview();
    }

    @GetMapping("/users")
    Admin.Page<Admin.Person> users(@RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page,
                                   @RequestParam(defaultValue = "") @Size(max = 254) String q,
                                   @RequestParam(defaultValue = "") String status) {
        return directory.users(page, q.strip(), status);
    }

    @GetMapping("/users/{id}")
    Admin.Person person(@PathVariable String id) {
        return directory.person(id);
    }

    @PostMapping("/users/{id}")
    Admin.Done user(@PathVariable String id, @Valid @RequestBody Admin.UserChange change, HttpSession session) {
        users.change(sessions.member(session), id, change);
        return new Admin.Done(true);
    }

    @GetMapping("/sessions")
    Admin.Page<Admin.LoginSession> sessions(@RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page,
                                            @RequestParam(defaultValue = "") @Size(max = 36) String userId,
                                            HttpSession session) {
        return directory.sessions(sessions.member(session), page, userId);
    }

    @PostMapping("/sessions/{id}/revoke")
    Admin.Done revoke(@PathVariable String id, @Valid @RequestBody Requests.Code form, HttpSession session) {
        users.revokeSession(sessions.member(session), id, form.code());
        return new Admin.Done(true);
    }

    @GetMapping("/activity")
    Admin.Page<Admin.Event> activity(@RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page,
                                     @RequestParam(defaultValue = "") @Size(max = 48) String type) {
        return directory.activity(page, type);
    }

    @GetMapping("/applications")
    Admin.Page<Admin.Application> apps(@RequestParam(defaultValue = "1") @Min(1) @Max(1000000) int page) {
        return applications.list(page);
    }

    @GetMapping("/applications/{id}")
    Admin.Application app(@PathVariable String id) {
        return applications.get(id);
    }

    @PostMapping("/applications")
    Admin.AppResult create(@Valid @RequestBody Admin.AppForm input, HttpSession session) {
        return applications.create(sessions.member(session), input);
    }

    @PostMapping("/applications/{id}")
    Admin.AppResult edit(@PathVariable String id, @Valid @RequestBody Admin.AppForm input, HttpSession session) {
        return applications.edit(sessions.member(session), id, input);
    }

    @PostMapping("/applications/{id}/status")
    Admin.AppResult status(@PathVariable String id, @Valid @RequestBody Admin.AppChange input, HttpSession session) {
        return applications.change(sessions.member(session), id, input);
    }
}
