package com.example.cinema_booking_backend.repositories.user;

import com.example.cinema_booking_backend.dto.revenue.CinemaRevenueResponse;
import com.example.cinema_booking_backend.dto.revenue.MovieRevenueResponse;
import com.example.cinema_booking_backend.dto.ticket.OrderListResponse;
import com.example.cinema_booking_backend.enums.common.TicketStatus;
import com.example.cinema_booking_backend.entity.Ticket;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TicketRepository extends JpaRepository<Ticket, UUID> {
    @Query("SELECT t.seat.id FROM Ticket t WHERE t.showtime.id = :showtimeId AND t.status IN ('BOOKED', 'PENDING')")
    List<UUID> findReservedSeatIdsByShowtimeId(@Param("showtimeId") UUID showtimeId);

    boolean existsByShowtimeIdAndSeatIdAndStatus(UUID showtimeId, UUID seatId, TicketStatus status);

    @Query("SELECT t FROM Ticket t WHERE t.user.id = :userId AND t.status IN ('BOOKED', 'CANCELLED')")
    Page<Ticket> findByUserId(@Param("userId") UUID userId, Pageable pageable);

    Optional<Ticket> findByIdAndUserId(UUID ticketId, UUID userId);

    boolean existsByOrderCode(String orderCode);

    @Query("SELECT new com.example.cinema_booking_backend.dto.ticket.OrderListResponse(" +
            "t.orderCode, " +
            "t.showtime, " +
            "SUM(t.finalPrice), " +
            "t.status, " +
            "MAX(t.createdAt)) " +
            "FROM Ticket t " +
            "JOIN t.showtime s " +
            "JOIN s.movie m " +
            "WHERE (COALESCE(:date, NULL) IS NULL OR CAST(t.createdAt AS date) = :date) " +
            "AND (:movieTitle IS NULL OR LOWER(CAST(m.movieName AS text)) LIKE LOWER(CONCAT('%', CAST(:movieTitle AS text), '%'))) " +
            "AND (:orderCode IS NULL OR LOWER(CAST(t.orderCode AS text)) LIKE LOWER(CONCAT('%', CAST(:orderCode AS text), '%'))) " +
            "GROUP BY t.orderCode, t.showtime, t.status " +
            "ORDER BY MAX(t.createdAt) DESC")
    Page<OrderListResponse> findAllGroupedWithFilters(
            @Param("date") java.time.LocalDate date,
            @Param("movieTitle") String movieTitle,
            @Param("orderCode") String orderCode,
            Pageable pageable);

    List<Ticket> findByOrderCode(String orderCode);

    @Query("SELECT SUM(t.finalPrice) FROM Ticket t " +
            "WHERE t.status IN (:statuses) " +
            "AND FUNCTION('DATE', t.createdAt) = :date")
    Optional<BigDecimal> calculateTotalRevenueByDate(
            @Param("statuses") List<TicketStatus> statuses,
            @Param("date") LocalDate date);

    @Query("SELECT COUNT(t) FROM Ticket t WHERE t.status IN :statuses AND t.createdAt >= :startDate AND t.createdAt <= :endDate")
    long countTicketsByStatusesAndBookingAtBetween(
            @Param("statuses") List<TicketStatus> statuses,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    @Query("SELECT SUM(t.finalPrice) FROM Ticket t WHERE t.status IN :statuses AND t.createdAt BETWEEN :startDate AND :endDate")
    Optional<BigDecimal> calculateTotalRevenueByStatusesAndCreatedAtBetween(
            @Param("statuses") List<TicketStatus> statuses,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    @Query("SELECT new com.example.cinema_booking_backend.dto.revenue.MovieRevenueResponse(" +
            "m.movieName, COUNT(t), SUM(t.finalPrice)) " +
            "FROM Ticket t " +
            "JOIN t.showtime s " +
            "JOIN s.movie m " +
            "WHERE t.status IN :statuses " +
            "GROUP BY m.movieName")
    Page<MovieRevenueResponse> getMovieRevenueReport(
            @Param("statuses") List<TicketStatus> statuses,
            Pageable pageable);

    @Query("SELECT new com.example.cinema_booking_backend.dto.revenue.CinemaRevenueResponse(" +
            "c.name, COUNT(t), SUM(t.finalPrice)) " +
            "FROM Ticket t " +
            "JOIN t.showtime s " +
            "JOIN s.room r " +
            "JOIN r.cinema c " +
            "WHERE t.status IN :statuses " +
            "GROUP BY c.name")
    Page<CinemaRevenueResponse> getAllCinemaRevenueReport(
            @Param("statuses") List<TicketStatus> statuses,
            Pageable pageable);

    @Query("SELECT c.name, t.createdAt, COUNT(t), SUM(t.finalPrice) " +
            "FROM Ticket t " +
            "JOIN t.showtime s " +
            "JOIN s.room r " +
            "JOIN r.cinema c " +
            "WHERE t.status IN :statuses " +
            "AND t.createdAt >= :startDateTime " +
            "AND t.createdAt <= :endDateTime " +
            "GROUP BY c.name, t.createdAt")
    List<Object[]> getRawCinemaRevenueReport(
            @Param("statuses") List<TicketStatus> statuses,
            @Param("startDateTime") LocalDateTime startDateTime,
            @Param("endDateTime") LocalDateTime endDateTime);
}
