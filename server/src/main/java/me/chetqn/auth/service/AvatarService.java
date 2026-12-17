package me.chetqn.auth.service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

import me.chetqn.auth.exception.ApiException;
import org.springframework.stereotype.Service;

@Service
public class AvatarService {
    private static final String PREFIX = "data:image/jpeg;base64,";

    public String validate(String avatar) {
        if (avatar == null) return null;
        if (!avatar.startsWith(PREFIX) || avatar.length() > 200_000) throw invalid();
        // Check dimensions before decoding, then re-encode pixels to discard trailing data and EXIF.
        var reader = ImageIO.getImageReadersByFormatName("JPEG").next();
        try (var in = new MemoryCacheImageInputStream(new ByteArrayInputStream(
                Base64.getDecoder().decode(avatar.substring(PREFIX.length()))))) {
            reader.setInput(in, true, true);
            if (reader.getWidth(0) != 256 || reader.getHeight(0) != 256) throw invalid();
            var image = reader.read(0);
            var out = new ByteArrayOutputStream();
            if (!ImageIO.write(image, "jpeg", out)) throw invalid();
            return PREFIX + Base64.getEncoder().encodeToString(out.toByteArray());
        }
        catch (IOException | IllegalArgumentException ex) {
            throw invalid();
        }
        finally {
            reader.dispose();
        }
    }

    private static ApiException invalid() {
        return new ApiException(400, "Choose a valid 256 × 256 JPEG photo.");
    }
}
