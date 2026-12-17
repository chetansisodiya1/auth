package me.chetqn.auth.security;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Arrays;
import java.util.HashMap;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

public final class GitHubUserService implements OAuth2UserService<OAuth2UserRequest, OAuth2User> {
    private final DefaultOAuth2UserService profiles = new DefaultOAuth2UserService();
    private final RestClient client;

    public GitHubUserService() {
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(8));
        client = RestClient.builder().requestFactory(factory).build();
    }

    @Override
    public OAuth2User loadUser(OAuth2UserRequest request) {
        if (!"github".equals(request.getClientRegistration().getRegistrationId())) {
            throw new OAuth2AuthenticationException("invalid_provider");
        }
        var profile = profiles.loadUser(request);
        // GitHub's /user email can be null or public. Use the verified primary address explicitly.
        try {
            var emails = client.get().uri(request.getClientRegistration().getProviderDetails().getUserInfoEndpoint().getUri()
                            + "/emails")
                    .headers(headers -> headers.setBearerAuth(request.getAccessToken().getTokenValue()))
                    .retrieve().body(Address[].class);
            String email = primary(emails);
            var attributes = new HashMap<>(profile.getAttributes());
            attributes.put("verified_primary_email", email);
            return new DefaultOAuth2User(profile.getAuthorities(), attributes, "id");
        }
        catch (RestClientException ex) {
            throw new OAuth2AuthenticationException("email_lookup_failed");
        }
    }

    static String primary(Address[] emails) {
        if (emails == null) throw new OAuth2AuthenticationException("verified_email_required");
        return Arrays.stream(emails).filter(address -> address.primary() && address.verified() && address.email() != null)
                .map(Address::email).findFirst().orElseThrow(() -> new OAuth2AuthenticationException("verified_email_required"));
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Address(String email, boolean verified, boolean primary) {}
}
