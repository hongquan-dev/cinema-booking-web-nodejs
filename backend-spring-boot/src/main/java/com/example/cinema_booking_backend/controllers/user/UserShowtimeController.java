package com.example.cinema_booking_backend.controllers.user;

import com.example.cinema_booking_backend.dto.showtime.MovieShowtimeResponse;
import com.example.cinema_booking_backend.dto.showtime.ShowtimeRequest;
import com.example.cinema_booking_backend.entity.Showtime;
import com.example.cinema_booking_backend.services.admin.ShowtimeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/showtimes")
public class UserShowtimeController {

    @Autowired
    private ShowtimeService showtimeService;

    @GetMapping("/cinema/{cinemaId}")
    public ResponseEntity<Map<String, Object>> getByCinema(
            @PathVariable UUID cinemaId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        Map<String, Object> response = new HashMap<>();
        try {
            Page<Showtime> showtimePage = showtimeService.getShowtimesByCinema(cinemaId, page, size);

            if (showtimePage.isEmpty()) {
                response.put("message", "No showtimes found for this cinema");
            } else {
                response.put("message", "Fetched cinema showtimes successfully");
            }

            response.put("showtimes", showtimePage.getContent());
            response.put("currentPage", showtimePage.getNumber() + 1);
            response.put("totalItems", showtimePage.getTotalElements());
            response.put("totalPages", showtimePage.getTotalPages());
            response.put("pageSize", showtimePage.getSize());

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @GetMapping("/detail/{id}")
    public ResponseEntity<Map<String, Object>> getById(@PathVariable UUID id) {
        Map<String, Object> response = new HashMap<>();
        try {
            Showtime showtime = showtimeService.getShowtimeById(id);

            response.put("message", "Fetched showtime details successfully");
            response.put("data", showtime);

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
        }
    }

    @GetMapping("/grouped")
    public ResponseEntity<Map<String, Object>> getGrouped(
            @RequestParam UUID cinemaId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        Map<String, Object> response = new HashMap<>();
        try {
            List<MovieShowtimeResponse> groupedData =
                    showtimeService.getGroupedShowtimesByCinemaAndDate(cinemaId, date);

            response.put("message", "Fetched grouped showtimes for cinema successfully");
            response.put("data", groupedData);

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @GetMapping("/grouped/{movieId}")
    public ResponseEntity<Map<String, Object>> getGroupedByMovie(
            @PathVariable UUID movieId,
            @RequestParam UUID cinemaId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam String roomType
    ) {
        Map<String, Object> response = new HashMap<>();
        try {
            MovieShowtimeResponse data = showtimeService.getGroupedShowtimesByMovieAndCinema(
                    movieId, cinemaId, date, roomType
            );

            response.put("message", "Fetched showtimes for movie " + movieId + " successfully");
            response.put("data", data);

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }
}