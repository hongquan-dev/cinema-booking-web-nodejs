package com.example.cinema_booking_backend.controllers.user;

import com.example.cinema_booking_backend.services.user.PaymentService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/payment")
public class PaymentController {

    @Autowired
    private PaymentService paymentService;

    @PostMapping("/create-url")
    public ResponseEntity<?> createPaymentUrl(
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        try {
            String paymentUrl = paymentService.createPaymentUrl(payload, request);
            Map<String, String> response = new HashMap<>();
            response.put("paymentUrl", paymentUrl);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body("System error: " + e.getMessage());
        }
    }

    @GetMapping("/vnpay-callback")
    public ResponseEntity<?> handleVNPAYCallback(
            @RequestParam("vnp_TxnRef") String orderCode,
            @RequestParam("vnp_ResponseCode") String responseCode) {

        Map<String, String> result = paymentService.processCallback(orderCode, responseCode);

        if ("NOT_FOUND".equals(result.get("status"))) {
            return ResponseEntity.badRequest().body(result.get("message"));
        }

        return ResponseEntity.ok(result);
    }
}