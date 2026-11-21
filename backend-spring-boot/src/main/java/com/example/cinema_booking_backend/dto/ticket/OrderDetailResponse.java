package com.example.cinema_booking_backend.dto.ticket;

import com.example.cinema_booking_backend.enums.common.TicketStatus;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class OrderDetailResponse {
    private String orderCode;
    private TicketStatus status;
    private LocalDateTime createdAt;
    private BigDecimal totalAmount;
    private BigDecimal discount;
    private BigDecimal finalTotalAmount;

    private String customerName;
    private String userName;
    private String email;
    private Boolean verify;
    private String phoneNumber;

    private String movieName;
    private String theaterName;
    private String roomName;
    private String roomType;
    private LocalDateTime startTime;
    private LocalDateTime endTime;

    private List<SeatDetailDto> seats;

    @Data
    public static class SeatDetailDto {
        private String seatNumber;
        private String seatType;
        private BigDecimal price;
    }
}