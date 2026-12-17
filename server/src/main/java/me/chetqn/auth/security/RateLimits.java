package me.chetqn.auth.security;

import java.time.Duration;
import java.util.HexFormat;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.github.bucket4j.Bucket;
import me.chetqn.auth.exception.ApiException;
import org.springframework.stereotype.Component;

@Component
public class RateLimits {
    private final Cache<String, Bucket> buckets = Caffeine.newBuilder()
            .maximumSize(50_000).expireAfterAccess(Duration.ofHours(1)).build();
    private final Secrets secrets;

    public RateLimits(Secrets secrets) {
        this.secrets = secrets;
    }

    public void check(String action, String identifier, int count, Duration window) {
        String key = HexFormat.of().formatHex(secrets.digest(action, identifier));
        Bucket bucket = buckets.get(key, ignored -> Bucket.builder()
                .addLimit(limit -> limit.capacity(count).refillGreedy(count, window)).build());
        if (!bucket.tryConsume(1)) throw ApiException.limited();
    }
}
