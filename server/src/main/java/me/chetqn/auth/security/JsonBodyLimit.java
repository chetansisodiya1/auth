package me.chetqn.auth.security;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Type;

import me.chetqn.auth.controller.AuthController;
import me.chetqn.auth.exception.ApiException;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.RequestBodyAdviceAdapter;

@ControllerAdvice(basePackageClasses = AuthController.class)
public final class JsonBodyLimit extends RequestBodyAdviceAdapter {
    static final int MAX_BYTES = 240_000;
    static final String TOO_LARGE = "The request is too large.";

    @Override
    public boolean supports(MethodParameter parameter, Type type, Class<? extends HttpMessageConverter<?>> converter) {
        return true;
    }

    @Override
    public HttpInputMessage beforeBodyRead(HttpInputMessage request, MethodParameter parameter, Type type,
                                           Class<? extends HttpMessageConverter<?>> converter) throws IOException {
        // RequestGuard already checked fixed-length requests. Bound chunked uploads before JSON decoding.
        if (request.getHeaders().getContentLength() >= 0) return request;
        byte[] body = request.getBody().readNBytes(MAX_BYTES + 1);
        if (body.length > MAX_BYTES) throw new ApiException(413, TOO_LARGE);
        return new HttpInputMessage() {
            public HttpHeaders getHeaders() { return request.getHeaders(); }
            public InputStream getBody() { return new ByteArrayInputStream(body); }
        };
    }
}
