package com.example.cinema_booking_backend.repositories.admin;

import com.example.cinema_booking_backend.entity.Cinema;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import java.util.Optional;
import java.util.UUID;

public interface CinemaRepository extends JpaRepository<Cinema, UUID> {
    Page<Cinema> findByNameContainingIgnoreCase(String name, Pageable pageable);

    @Query("SELECT c FROM Cinema c ORDER BY c.createdAt ASC LIMIT 1")
    Optional<Cinema> findFirstByOrderByCreatedAtAsc();
}