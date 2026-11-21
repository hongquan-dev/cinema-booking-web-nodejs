package com.example.cinema_booking_backend.services.admin;

import com.example.cinema_booking_backend.dto.revenue.CinemaMonthlyRevenueResponse;
import com.example.cinema_booking_backend.dto.revenue.CinemaRevenueResponse;
import com.example.cinema_booking_backend.dto.revenue.MovieRevenueResponse;
import com.example.cinema_booking_backend.enums.common.TicketStatus;
import com.example.cinema_booking_backend.repositories.user.TicketRepository;
import com.example.cinema_booking_backend.repositories.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.PageRequest;

@Service
public class DashboardService {

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private UserRepository userRepository;

    public BigDecimal getRevenueByDate(LocalDate date) {
        List<TicketStatus> targetStatuses = Arrays.asList(TicketStatus.BOOKED, TicketStatus.CANCELLED);
        return ticketRepository.calculateTotalRevenueByDate(targetStatuses, date)
                .orElse(BigDecimal.ZERO);
    }

    public long getNewUsersCountByDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new IllegalArgumentException("The end date must not be earlier than the start date");
        }

        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(23, 59, 59);

        return userRepository.countUsersByCreatedAtBetween(start, end);
    }

    public long getTotalTicketsByDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new IllegalArgumentException("The end date must not be earlier than the start date");
        }

        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(23, 59, 59);

        List<TicketStatus> targetStatuses = Arrays.asList(TicketStatus.BOOKED, TicketStatus.CANCELLED);

        return ticketRepository.countTicketsByStatusesAndBookingAtBetween(targetStatuses, start, end);
    }

    public BigDecimal getTotalRevenueByDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new IllegalArgumentException("The end date must not be earlier than the start date");
        }

        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(23, 59, 59);

        List<TicketStatus> targetStatuses = Arrays.asList(TicketStatus.BOOKED);

        return ticketRepository.calculateTotalRevenueByStatusesAndCreatedAtBetween(targetStatuses, start, end)
                .orElse(BigDecimal.ZERO);
    }

    public Page<MovieRevenueResponse> getMovieRevenueReport(int page, int size) {
        if (page < 1) throw new IllegalArgumentException("Page number must be at least 1");
        if (size <= 0) throw new IllegalArgumentException("Page size must be greater than 0");

        int internalPage = page - 1;
        Pageable pageable = PageRequest.of(internalPage, size);

        List<TicketStatus> targetStatuses = Arrays.asList(TicketStatus.BOOKED, TicketStatus.CANCELLED);

        return ticketRepository.getMovieRevenueReport(targetStatuses, pageable);

    }

    public Page<CinemaRevenueResponse> getAllCinemaRevenueReport(int page, int size) {
        if (page < 1) throw new IllegalArgumentException("Page number must be at least 1");
        if (size <= 0) throw new IllegalArgumentException("Page size must be greater than 0");

        Pageable pageable = PageRequest.of(page - 1, size);
        List<TicketStatus> targetStatuses = Arrays.asList(TicketStatus.BOOKED, TicketStatus.CANCELLED);

        return ticketRepository.getAllCinemaRevenueReport(targetStatuses, pageable);
    }

    public List<CinemaMonthlyRevenueResponse> getCinemaRevenueByMonthRange(String startMonth, String endMonth) {
        YearMonth startYM = YearMonth.parse(startMonth);
        YearMonth endYM = YearMonth.parse(endMonth);

        if (endYM.isBefore(startYM)) {
            throw new IllegalArgumentException("End month must not be earlier than start month");
        }

        LocalDateTime start = startYM.atDay(1).atStartOfDay();
        LocalDateTime end = endYM.atEndOfMonth().atTime(23, 59, 59);

        List<Object[]> rawData = ticketRepository.getRawCinemaRevenueReport(
                Arrays.asList(TicketStatus.BOOKED, TicketStatus.CANCELLED), start, end);

        return rawData.stream()
                .collect(Collectors.groupingBy(
                        row -> row[0] + "_" + ((LocalDateTime) row[1]).format(DateTimeFormatter.ofPattern("MM/yyyy")),
                        Collectors.collectingAndThen(Collectors.toList(), list -> {
                            String name = (String) list.get(0)[0];
                            String month = ((LocalDateTime) list.get(0)[1]).format(DateTimeFormatter.ofPattern("MM/yyyy"));
                            Long tickets = list.stream().mapToLong(row -> (Long) row[2]).sum();
                            BigDecimal revenue = list.stream().map(row -> (BigDecimal) row[3]).reduce(BigDecimal.ZERO, BigDecimal::add);
                            return new CinemaMonthlyRevenueResponse(name, month, tickets, revenue);
                        })
                )).values().stream().toList();
    }
}