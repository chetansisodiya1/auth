package me.chetqn.auth.config;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Base64;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import me.chetqn.auth.repository.UserRepository;
import org.bouncycastle.crypto.ec.CustomNamedCurves;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ResourceLoader;
import org.springframework.security.config.annotation.web.configuration.OAuth2AuthorizationServerConfiguration;
import org.springframework.security.oauth2.core.oidc.endpoint.OidcParameterNames;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.authorization.token.JwtEncodingContext;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenCustomizer;

@Configuration(proxyBeanMethods = false)
public class SigningConfig {
    @Bean
    ECKey currentSigningKey(AuthProperties config, ResourceLoader resources) throws Exception {
        var factory = KeyFactory.getInstance("EC");
        var key = (ECPrivateKey) factory.generatePrivate(new PKCS8EncodedKeySpec(readPem(config.signingKey(), resources)));
        var curve = CustomNamedCurves.getByName("secp256r1");
        if (!curve.getN().equals(key.getParams().getOrder())) throw new IllegalArgumentException("Expected P-256 key");
        var point = curve.getG().multiply(key.getS()).normalize();
        BigInteger x = point.getAffineXCoord().toBigInteger();
        BigInteger y = point.getAffineYCoord().toBigInteger();
        var publicKey = (ECPublicKey) factory.generatePublic(new ECPublicKeySpec(new ECPoint(x, y), key.getParams()));
        return new ECKey.Builder(Curve.P_256, publicKey).privateKey(key).algorithm(JWSAlgorithm.ES256)
                .keyUse(KeyUse.SIGNATURE).keyIDFromThumbprint().build();
    }

    @Bean
    JWKSource<SecurityContext> jwkSource(ECKey current, AuthProperties config, ResourceLoader resources) throws Exception {
        var keys = new ArrayList<JWK>();
        keys.add(current);
        if (config.previousPublicKey() != null && !config.previousPublicKey().isBlank()) {
            var encoded = new X509EncodedKeySpec(readPem(config.previousPublicKey(), resources));
            var old = (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(encoded);
            keys.add(new ECKey.Builder(Curve.P_256, old).algorithm(JWSAlgorithm.ES256)
                    .keyUse(KeyUse.SIGNATURE).keyIDFromThumbprint().build());
        }
        return new ImmutableJWKSet<>(new JWKSet(keys));
    }

    private static byte[] readPem(String location, ResourceLoader resources) throws Exception {
        if (!location.startsWith("file:")) throw new IllegalArgumentException("Signing keys must use file: locations");
        String pem = resources.getResource(location).getContentAsString(StandardCharsets.US_ASCII);
        return Base64.getMimeDecoder().decode(pem.replaceAll("-----[^-]+-----", ""));
    }

    @Bean
    JwtDecoder jwtDecoder(JWKSource<SecurityContext> source, AuthProperties properties) {
        var decoder = (NimbusJwtDecoder) OAuth2AuthorizationServerConfiguration.jwtDecoder(source);
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(properties.origin().toString()));
        return decoder;
    }

    @Bean
    OAuth2TokenCustomizer<JwtEncodingContext> claims(ECKey key, UserRepository users, AuthProperties config) {
        return context -> {
            context.getJwsHeader().algorithm(SignatureAlgorithm.ES256).keyId(key.getKeyID());
            if (!OidcParameterNames.ID_TOKEN.equals(context.getTokenType().getValue())) return;
            var claims = context.getClaims();
            claims.expiresAt(claims.build().getIssuedAt().plus(config.tokenLifetime()));
            var user = users.findById(context.getPrincipal().getName()).orElseThrow();
            if (context.getAuthorizedScopes().contains("profile")) claims.claim("name", user.name());
            if (context.getAuthorizedScopes().contains("email")) {
                claims.claim("email", user.email()).claim("email_verified", true);
            }
        };
    }
}
