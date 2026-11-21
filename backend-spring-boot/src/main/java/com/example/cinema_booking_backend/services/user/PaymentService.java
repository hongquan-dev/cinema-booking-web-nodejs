package com.example.cinema_booking_backend.services.user;

import com.example.cinema_booking_backend.configs.VNPAYConfig;
import com.example.cinema_booking_backend.enums.common.TicketStatus;
import com.example.cinema_booking_backend.entity.Seat;
import com.example.cinema_booking_backend.entity.Showtime;
import com.example.cinema_booking_backend.entity.Ticket;
import com.example.cinema_booking_backend.entity.User;
import com.example.cinema_booking_backend.repositories.user.TicketRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.security.SecureRandom;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class PaymentService {

    @Value("${vnpay.vnp_Url}")
    private String vnp_Url;
    @Value("${vnpay.vnp_TmnCode}")
    private String vnp_TmnCode;
    @Value("${vnpay.vnp_HashSecret}")
    private String vnp_HashSecret;
    @Value("${vnpay.vnp_ReturnUrl}")
    private String vnp_ReturnUrl;

    @PersistenceContext
    private EntityManager entityManager;

    @Autowired
    private TicketRepository ticketRepository;
    private final SecureRandom random = new SecureRandom();

    @Transactional
    public String createPaymentUrl(Map<String, Object> payload, HttpServletRequest request) throws Exception {
        String userIdStr = (String) payload.get("userId");
        String showtimeIdStr = (String) payload.get("showtimeId");
        List<String> seatIdsStr = (List<String>) payload.get("seatIds");
        Double totalPrice = Double.valueOf(payload.get("totalPrice").toString());

        String orderCode = generateUniqueOrderCode();

        User user = entityManager.find(User.class, UUID.fromString(userIdStr));
        Showtime showtime = entityManager.find(Showtime.class, UUID.fromString(showtimeIdStr));

        if (user == null || showtime == null) {
            throw new IllegalArgumentException("User information or showtime details do not exist.");
        }

        List<UUID> seatUuids = seatIdsStr.stream().map(UUID::fromString).toList();
        Long activeTicketsCount = entityManager.createQuery(
                        "SELECT COUNT(t) FROM Ticket t WHERE t.showtime.id = :showtimeId " +
                                "AND t.seat.id IN :seatIds AND (t.status = :booked OR t.status = :pending)", Long.class)
                .setParameter("showtimeId", UUID.fromString(showtimeIdStr))
                .setParameter("seatIds", seatUuids)
                .setParameter("booked", TicketStatus.BOOKED)
                .setParameter("pending", TicketStatus.PENDING)
                .getSingleResult();

        if (activeTicketsCount > 0) {
            throw new IllegalArgumentException("One or more selected seats are currently being processed or already booked.");
        }

        for (String seatIdStr : seatIdsStr) {
            Seat seat = entityManager.find(Seat.class, UUID.fromString(seatIdStr));
            if (seat != null) {
                Ticket ticket = new Ticket();
                ticket.setOrderCode(orderCode);
                ticket.setUser(user);
                ticket.setShowtime(showtime);
                ticket.setSeat(seat);
                ticket.setStatus(TicketStatus.PENDING);
                ticket.setFinalPrice(BigDecimal.valueOf(totalPrice / seatIdsStr.size()));

                entityManager.persist(ticket);
            }
        }

        long amount = (long) (totalPrice * 100);

        Map<String, String> vnp_Params = new HashMap<>();
        vnp_Params.put("vnp_Version", "2.1.0");
        vnp_Params.put("vnp_Command", "pay");
        vnp_Params.put("vnp_TmnCode", vnp_TmnCode);
        vnp_Params.put("vnp_Amount", String.valueOf(amount));
        vnp_Params.put("vnp_CurrCode", "VND");
        vnp_Params.put("vnp_TxnRef", orderCode);
        vnp_Params.put("vnp_OrderInfo", "Thanh toan ve xem phim cho don hang: " + orderCode);
        vnp_Params.put("vnp_OrderType", "other");
        vnp_Params.put("vnp_Locale", "vn");
        vnp_Params.put("vnp_ReturnUrl", vnp_ReturnUrl);
        vnp_Params.put("vnp_IpAddr", VNPAYConfig.getIpAddress(request));

        Calendar cld = Calendar.getInstance(TimeZone.getTimeZone("Etc/GMT+7"));
        SimpleDateFormat formatter = new SimpleDateFormat("yyyyMMddHHmmss");
        String vnp_CreateDate = formatter.format(cld.getTime());
        vnp_Params.put("vnp_CreateDate", vnp_CreateDate);

        cld.add(Calendar.MINUTE, 5);
        String vnp_ExpireDate = formatter.format(cld.getTime());
        vnp_Params.put("vnp_ExpireDate", vnp_ExpireDate);

        List fieldNames = new ArrayList(vnp_Params.keySet());
        Collections.sort(fieldNames);
        StringBuilder hashData = new StringBuilder();
        StringBuilder query = new StringBuilder();
        Iterator itr = fieldNames.iterator();
        while (itr.hasNext()) {
            String fieldName = (String) itr.next();
            String fieldValue = (String) vnp_Params.get(fieldName);
            if ((fieldValue != null) && (fieldValue.length() > 0)) {
                hashData.append(fieldName).append('=').append(URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII.toString()));
                query.append(URLEncoder.encode(fieldName, StandardCharsets.US_ASCII.toString())).append('=').append(URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII.toString()));
                if (itr.hasNext()) {
                    query.append('&');
                    hashData.append('&');
                }
            }
        }

        String queryUrl = query.toString();
        String vnp_SecureHash = VNPAYConfig.hmacSHA512(vnp_HashSecret, hashData.toString());
        queryUrl += "&vnp_SecureHash=" + vnp_SecureHash;

        return vnp_Url + "?" + queryUrl;
    }

    @Transactional
    public Map<String, String> processCallback(String orderCode, String responseCode) {
        List<Ticket> tickets = entityManager.createQuery(
                        "SELECT t FROM Ticket t WHERE t.orderCode = :orderCode", Ticket.class)
                .setParameter("orderCode", orderCode)
                .getResultList();

        if (tickets.isEmpty()) {
            return Map.of("status", "NOT_FOUND", "message", "No matching order found.");
        }

        if ("00".equals(responseCode)) {
            for (Ticket ticket : tickets) {
                ticket.setStatus(TicketStatus.BOOKED);
                entityManager.merge(ticket);
            }
            return Map.of("status", "SUCCESS", "message", "Booking successfully.");
        } else {
            for (Ticket ticket : tickets) {
                ticket.setStatus(TicketStatus.CANCELLED);
                entityManager.merge(ticket);
            }
            return Map.of("status", "FAILED", "message", "Booking failed.");
        }
    }

    private String generateUniqueOrderCode() {
        String prefix = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyMMdd"));
        String orderCode;
        boolean exists;

        do {
            int randomNumber = random.nextInt(900) + 100;
            orderCode = prefix + randomNumber;

            exists = ticketRepository.existsByOrderCode(orderCode);
        } while (exists);

        return orderCode;
    }
}