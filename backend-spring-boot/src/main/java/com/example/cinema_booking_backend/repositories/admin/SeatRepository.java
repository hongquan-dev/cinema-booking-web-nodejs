package com.example.cinema_booking_backend.repositories.admin;

import com.example.cinema_booking_backend.entity.Seat;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
import java.util.List;

public interface SeatRepository extends JpaRepository<Seat, UUID> {
    void deleteByRoomId(UUID roomId);

    List<Seat> findByRoomIdOrderByRowIndexAscColIndexAsc(UUID roomId);

    List<Seat> findByRoomId(UUID id);
}