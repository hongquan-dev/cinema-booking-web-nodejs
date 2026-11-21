package com.example.cinema_booking_backend.configs;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Configuration;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;

@Configuration
public class VNPAYConfig {

    public static String hashAllFields(Map fields, String secretKey) {
        List fieldNames = new ArrayList(fields.keySet());
        Collections.sort(fieldNames);
        StringBuilder sb = new StringBuilder();
        Iterator itr = fieldNames.iterator();
        while (itr.hasNext()) {
            String fieldName = (String) itr.next();
            String fieldValue = (String) fields.get(fieldName);
            if ((fieldValue != null) && (fieldValue.length() > 0)) {
                sb.append(fieldName);
                sb.append("=");

                String rawEncoded = URLEncoder.encode(fieldValue, StandardCharsets.UTF_8);
                sb.append(rawEncoded.replace("+", "%20"));

                if (itr.hasNext()) {
                    sb.append("&");
                }
            }
        }
        return hmacSHA512(secretKey, sb.toString());
    }

    public static String hmacSHA512(final String key, final String data) {
        try {
            if (key == null || data == null) {
                throw new NullPointerException("Key or Data payload cannot be null");
            }
            byte[] hmacKeyBytes = key.getBytes(StandardCharsets.UTF_8);
            byte[] hmacDataBytes = data.getBytes(StandardCharsets.UTF_8);
            byte[] hmacResult = hmacCore(hmacKeyBytes, hmacDataBytes);

            StringBuilder sb = new StringBuilder(2 * hmacResult.length);
            for (byte b : hmacResult) {
                sb.append(String.format("%02x", b & 0xff));
            }
            return sb.toString();
        } catch (Exception ex) {
            return "";
        }
    }

    private static byte[] hmacCore(byte[] key, byte[] data) throws NoSuchAlgorithmException {
        MessageDigest md = MessageDigest.getInstance("SHA-512");

        if (key.length > 128) {
            key = md.digest(key);
        }
        byte[] ipad = new byte[128];
        byte[] opad = new byte[128];
        System.arraycopy(key, 0, ipad, 0, key.length);
        System.arraycopy(key, 0, opad, 0, key.length);

        for (int i = 0; i < 128; i++) {
            ipad[i] ^= 0x36;
            opad[i] ^= 0x5c;
        }

        md.update(ipad);
        md.update(data);
        byte[] innerHash = md.digest();

        md.reset();
        md.update(opad);
        md.update(innerHash);
        return md.digest();
    }

    public static String getIpAddress(HttpServletRequest request) {
        String ipAdress;
        try {
            ipAdress = request.getHeader("X-FORWARDED-FOR");
            if (ipAdress == null) {
                ipAdress = request.getRemoteAddr();
            }
        } catch (Exception e) {
            ipAdress = "127.0.0.1";
        }
        return ipAdress;
    }
}