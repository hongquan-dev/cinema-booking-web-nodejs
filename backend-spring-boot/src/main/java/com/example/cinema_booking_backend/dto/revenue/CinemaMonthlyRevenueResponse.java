package com.example.cinema_booking_backend.dto.revenue;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CinemaMonthlyRevenueResponse {
    private String cinemaName;
    private String monthYear;
    private Long totalTickets;
    private BigDecimal totalRevenue;
}