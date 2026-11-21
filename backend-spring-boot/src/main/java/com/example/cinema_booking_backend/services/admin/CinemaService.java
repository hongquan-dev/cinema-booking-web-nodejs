package com.example.cinema_booking_backend.services.admin;

import com.example.cinema_booking_backend.entity.Cinema;
import com.example.cinema_booking_backend.repositories.admin.CinemaRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class CinemaService {

    @Autowired
    private CinemaRepository cinemaRepository;

    @Transactional(rollbackFor = Exception.class)
    public Cinema createCinema(Cinema cinema) {
        try {
            return cinemaRepository.save(cinema);
        } catch (Exception e) {
            throw new RuntimeException("System error while saving cinema: " + e.getMessage());
        }
    }

    public org.springframework.data.domain.Page<Cinema> getAllCinemasPaged(int page, int size, String search) {
        try {
            if (page < 1) throw new IllegalArgumentException("Page number must be at least 1");
            if (size <= 0) throw new IllegalArgumentException("Page size must be greater than 0");

            int internalPage = page - 1;
            org.springframework.data.domain.Pageable pageable =
                    org.springframework.data.domain.PageRequest.of(internalPage, size, org.springframework.data.domain.Sort.by("createdAt").descending());

            if (search != null && !search.trim().isEmpty()) {
                return cinemaRepository.findByNameContainingIgnoreCase(search.trim(), pageable);
            } else {
                return cinemaRepository.findAll(pageable);
            }
        } catch (Exception e) {
            throw new RuntimeException("Database error while retrieving cinemas: " + e.getMessage());
        }
    }

    public Cinema getCinemaById(UUID id) {
        return cinemaRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Cinema not found with id: " + id));
    }

    @Transactional(rollbackFor = Exception.class)
    public Cinema updateCinema(UUID id, Cinema cinemaDetails) {
        Cinema existingCinema = cinemaRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Cinema not found with id: " + id));

        existingCinema.setName(cinemaDetails.getName());
        existingCinema.setAddress(cinemaDetails.getAddress());
        existingCinema.setPhoneNumber(cinemaDetails.getPhoneNumber());

        return cinemaRepository.save(existingCinema);
    }

    @Transactional(rollbackFor = Exception.class)
    public void deleteCinema(UUID id) {
        Cinema cinema = cinemaRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("No cinema found with ID: " + id));

        try {
            cinemaRepository.delete(cinema);
        } catch (Exception e) {
            throw new RuntimeException("System error when deleting cinema: " + e.getMessage());
        }
    }

    public UUID getOldestCinemaId() {
        return cinemaRepository.findFirstByOrderByCreatedAtAsc()
                .map(Cinema::getId)
                .orElseThrow(() -> new RuntimeException("No cinemas found in the system"));
    }
}