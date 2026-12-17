package me.chetqn.auth.service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.PreDestroy;
import me.chetqn.auth.config.AuthProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.util.HtmlUtils;

@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private final JavaMailSender sender;
    private final AuthProperties config;
    private final ApplicationEventPublisher events;
    private final Template verification;
    private final Template passwordReset;
    private final ThreadPoolExecutor queue = new ThreadPoolExecutor(2, 4, 30, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(128), Thread.ofPlatform().name("mail-", 0).factory(),
            new ThreadPoolExecutor.CallerRunsPolicy());

    public EmailService(JavaMailSender sender, AuthProperties config, ApplicationEventPublisher events) throws IOException {
        this.sender = sender;
        this.config = config;
        this.events = events;
        String layout = read("layout.html");
        verification = template(layout, "verify", "Your Chetqn Auth verification code",
                "Use this one-time code to finish creating your account.", config.emailLifetime().toMinutes());
        passwordReset = template(layout, "reset", "Reset your Chetqn Auth password",
                "Use this private link to choose a new password.", config.resetLifetime().toMinutes());
    }

    private static String read(String name) throws IOException {
        return new ClassPathResource("templates/" + name).getContentAsString(StandardCharsets.UTF_8);
    }

    private static Template template(String layout, String name, String subject, String preview, long minutes)
            throws IOException {
        String lifetime = minutes + (minutes == 1 ? " minute" : " minutes");
        String html = layout.replace("{{subject}}", HtmlUtils.htmlEscape(subject))
                .replace("{{preview}}", HtmlUtils.htmlEscape(preview))
                .replace("{{content}}", read(name + ".html")).replace("{{lifetime}}", lifetime);
        return new Template(subject, read(name + ".txt").replace("{{lifetime}}", lifetime), html);
    }

    public void verify(String email, String code) {
        events.publishEvent(new Delivery(email, verification, code));
    }

    public void reset(String email, String token) {
        events.publishEvent(new Delivery(email, passwordReset, config.origin() + "/reset-password?token=" + token));
    }

    @TransactionalEventListener
    void deliver(Delivery mail) {
        // Keep SMTP latency out of password reset responses. Never send a rolled-back token.
        queue.execute(() -> {
            try {
                var template = mail.template();
                var message = sender.createMimeMessage();
                var helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_RELATED,
                        StandardCharsets.UTF_8.name());
                helper.setTo(mail.recipient());
                helper.setFrom(config.from(), "Chetqn Auth");
                helper.setSubject(template.subject());
                helper.setText(template.plain().replace("{{value}}", mail.value()),
                        template.html().replace("{{value}}", HtmlUtils.htmlEscape(mail.value())));
                helper.addInline("ca-mark", new ClassPathResource("mail/ca.png"), "image/png");
                sender.send(message);
            }
            catch (Exception ex) {
                log.error("Mail delivery failed ({})", ex.getClass().getSimpleName());
            }
        });
    }

    @PreDestroy
    void shutdown() {
        queue.shutdown();
    }

    private record Template(String subject, String plain, String html) {}
    private record Delivery(String recipient, Template template, String value) {}
}
