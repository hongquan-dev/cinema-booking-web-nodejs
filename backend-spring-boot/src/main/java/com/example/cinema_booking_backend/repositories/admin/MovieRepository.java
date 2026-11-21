package com.example.cinema_booking_backend.repositories.admin;

import com.example.cinema_booking_backend.entity.Movie;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface MovieRepository extends JpaRepository<Movie, UUID> {
    Page<Movie> findByMovieNameContainingIgnoreCase(String movieName, Pageable pageable);

    Page<Movie> findByMovieNameContainingIgnoreCaseOrderByReleaseDateDesc(String movieName, Pageable pageable);

    Page<Movie> findAllByOrderByReleaseDateDesc(Pageable pageable);

    List<Movie> findByReleaseDateAfterOrderByReleaseDateAsc(LocalDate date);
}