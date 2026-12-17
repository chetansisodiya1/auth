package me.chetqn.auth;

import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.stream.Collectors;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

final class Browser {
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .version(HttpClient.Version.HTTP_1_1).build();
    private static final JsonMapper JSON = new JsonMapper();
    private final URI origin;
    String cookie = "";
    String csrf = "";
    String flow = "";

    Browser(int port) {
        origin = URI.create("http://127.0.0.1:" + port);
    }

    HttpResponse<String> get(String path) {
        return send(path, null, Map.of());
    }

    JsonNode session() {
        return read(get("/api/session"), 200);
    }

    JsonNode post(String path, Object data, int expected) {
        return read(send("/api/" + path, JSON.writeValueAsString(data),
                Map.of("X-CSRF-TOKEN", csrf, "Content-Type", "application/json")), expected);
    }

    HttpResponse<String> send(String path, String body, Map<String, String> headers) {
        return sendBody(path, body == null ? null : HttpRequest.BodyPublishers.ofString(body), headers);
    }

    HttpResponse<String> sendBody(String path, HttpRequest.BodyPublisher body, Map<String, String> headers) {
        URI url = origin.resolve(path);
        if (!url.getHost().equals(origin.getHost()) || url.getPort() != origin.getPort()) {
            throw new IllegalStateException("Tests must stay on the local server");
        }
        var request = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(12));
        if (!cookie.isBlank()) request.header("Cookie", cookie);
        if (!flow.isBlank()) request.header("X-Auth-Flow", flow);
        headers.forEach(request::header);
        if (body != null) request.POST(body);
        try {
            var response = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
            for (String header : response.headers().allValues("set-cookie")) {
                if (header.startsWith("CHETQN_SESSION=")) cookie = header.split(";")[0];
            }
            return response;
        }
        catch (IOException | InterruptedException ex) {
            throw new IllegalStateException(ex);
        }
    }

    JsonNode read(HttpResponse<String> response, int expected) {
        assertThat(response.statusCode()).as("HTTP status for " + response.uri().getPath()).isEqualTo(expected);
        var json = JSON.readTree(response.body());
        if (json.has("csrfToken")) csrf = json.get("csrfToken").asString();
        if (json.has("session")) csrf = json.get("session").get("csrfToken").asString();
        return json;
    }

    static String encode(String input) {
        return URLEncoder.encode(input, UTF_8);
    }

    static Map<String, String> params(String url) {
        return Arrays.stream(URI.create(url).getRawQuery().split("&")).map(pair -> pair.split("=", 2))
                .collect(Collectors.toMap(pair -> pair[0], pair -> URLDecoder.decode(pair[1], UTF_8)));
    }

    static String location(HttpResponse<String> response) {
        assertThat(response.statusCode()).isEqualTo(302);
        return response.headers().firstValue("location").orElseThrow();
    }

    static String basic(String id, String secret) {
        return "Basic " + Base64.getEncoder().encodeToString((id + ":" + secret).getBytes(UTF_8));
    }
}
