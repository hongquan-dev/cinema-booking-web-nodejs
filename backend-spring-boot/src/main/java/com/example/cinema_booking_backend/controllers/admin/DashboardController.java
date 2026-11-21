package com.example.cinema_booking_backend.controllers.admin;

import com.example.cinema_booking_backend.dto.revenue.CinemaMonthlyRevenueResponse;
import com.example.cinema_booking_backend.dto.revenue.CinemaRevenueResponse;
import com.example.cinema_booking_backend.dto.revenue.MovieRevenueResponse;
import com.example.cinema_booking_backend.services.admin.DashboardService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/dashboard")
public class DashboardController {

    @Autowired
    private DashboardService dashboardService;

    @GetMapping("/revenue")
    public ResponseEntity<?> getDailyRevenue(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        LocalDate targetDate = (date != null) ? date : LocalDate.now();

        try {
            BigDecimal revenue = dashboardService.getRevenueByDate(targetDate);

            return ResponseEntity.ok(Map.of(
                    "date", targetDate,
                    "totalRevenue", revenue
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error: " + e.getMessage()));
        }
    }

    @GetMapping("/new-users-count")
    public ResponseEntity<?> getNewUsersCount(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {

        if (endDate.isBefore(startDate)) {
            return ResponseEntity.badRequest().body(Map.of("message", "The end date must not be earlier than the start date"));
        }

        try {
            long count = dashboardService.getNewUsersCountByDateRange(startDate, endDate);

            return ResponseEntity.ok(Map.of(
                    "startDate", startDate,
                    "endDate", endDate,
                    "newUsersCount", count
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error: " + e.getMessage()));
        }
    }

    @GetMapping("/tickets-count")
    public ResponseEntity<?> getTicketsCount(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {

        if (endDate.isBefore(startDate)) {
            return ResponseEntity.badRequest().body(Map.of("message", "The end date must not be earlier than the start date"));
        }

        try {
            long count = dashboardService.getTotalTicketsByDateRange(startDate, endDate);

            return ResponseEntity.ok(Map.of(
                    "startDate", startDate,
                    "endDate", endDate,
                    "totalTickets", count
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error: " + e.getMessage()));
        }
    }

    @GetMapping("/revenue-range")
    public ResponseEntity<?> getTotalRevenue(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {

        if (endDate.isBefore(startDate)) {
            return ResponseEntity.badRequest().body(Map.of("message", "The end date must not be earlier than the start date"));
        }

        try {
            BigDecimal totalRevenue = dashboardService.getTotalRevenueByDateRange(startDate, endDate);

            return ResponseEntity.ok(Map.of(
                    "startDate", startDate,
                    "endDate", endDate,
                    "totalRevenue", totalRevenue
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error calculating total revenue: " + e.getMessage()));
        }
    }

    @GetMapping("/movies-revenue")
    public ResponseEntity<Map<String, Object>> getMovieRevenueReport(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {

        Map<String, Object> response = new HashMap<>();
        try {
            Page<MovieRevenueResponse> reportPage = dashboardService.getMovieRevenueReport(page, size);

            if (reportPage.isEmpty()) {
                response.put("message", "No revenue data found");
            } else {
                response.put("message", "Fetched revenue report successfully");
            }

            response.put("data", reportPage.getContent());
            response.put("currentPage", reportPage.getNumber() + 1);
            response.put("totalItems", reportPage.getTotalElements());
            response.put("totalPages", reportPage.getTotalPages());
            response.put("pageSize", reportPage.getSize());

            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            response.put("message", "Invalid parameters: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        } catch (Exception e) {
            response.put("message", "Error fetching movie revenue: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @GetMapping("/cinemas-revenue")
    public ResponseEntity<Map<String, Object>> getAllCinemaRevenueReport(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {

        Map<String, Object> response = new HashMap<>();
        try {
            Page<CinemaRevenueResponse> reportPage = dashboardService.getAllCinemaRevenueReport(page, size);

            response.put("data", reportPage.getContent());
            response.put("currentPage", reportPage.getNumber() + 1);
            response.put("totalItems", reportPage.getTotalElements());
            response.put("totalPages", reportPage.getTotalPages());
            response.put("pageSize", reportPage.getSize());
            response.put("message", "Fetched all cinema revenue report successfully");

            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            response.put("message", "Invalid parameters: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        } catch (Exception e) {
            response.put("message", "Error fetching cinema revenue: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @GetMapping("/revenue-range-list")
    public ResponseEntity<?> getCinemaRevenueByRange(
            @RequestParam String startMonth,
            @RequestParam String endMonth) {

        try {
            List<CinemaMonthlyRevenueResponse> report = dashboardService.getCinemaRevenueByMonthRange(startMonth, endMonth);
            return ResponseEntity.ok(Map.of("data", report));

        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("message", "Invalid parameters: " + e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error: " + e.getMessage()));
        }
    }
}