package com.example.cinema_booking_backend.controllers.admin;

import com.example.cinema_booking_backend.dto.common.MovieListResponse;
import com.example.cinema_booking_backend.entity.Movie;
import com.example.cinema_booking_backend.services.admin.MovieService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.data.domain.Page;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/movies")
public class AdminMovieController {

    @Autowired
    private MovieService movieService;

    @PostMapping(consumes = {MediaType.MULTIPART_FORM_DATA_VALUE})
    public ResponseEntity<Map<String, Object>> createMovie(
            @RequestPart("movie") String movieJson,
            @RequestPart(value = "file", required = false) MultipartFile file
    ) {
        Map<String, Object> response = new HashMap<>();
        try {
            ObjectMapper objectMapper = new ObjectMapper();
            objectMapper.registerModule(new JavaTimeModule());
            Movie movie = objectMapper.readValue(movieJson, Movie.class);

            Movie savedMovie = movieService.saveMovieWithPoster(movie, file);

            response.put("message", "Movie created successfully with poster");
            response.put("data", savedMovie);

            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (Exception e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getMovies(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String search
    ) {
        Map<String, Object> response = new HashMap<>();
        try {
            Page<MovieListResponse> moviePage = movieService.getAllMoviesPaged(page, size, search);

            if (moviePage.isEmpty()) {
                response.put("message", "No movies with name: " + search + " were found");
            } else {
                response.put("message", "Fetched movies successfully");
            }
            response.put("movies", moviePage.getContent());
            response.put("currentPage", moviePage.getNumber() + 1);
            response.put("totalItems", moviePage.getTotalElements());
            response.put("totalPages", moviePage.getTotalPages());
            response.put("pageSize", moviePage.getSize());

            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            response.put("message", "Invalid parameters: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
        } catch (Exception e) {
            response.put("message", "Could not fetch movie list: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getMovieById(@PathVariable UUID id) {
        Map<String, Object> response = new HashMap<>();
        try {
            Movie movie = movieService.getMovieById(id);

            response.put("message", "Fetched movie details successfully");
            response.put("data", movie);
            return ResponseEntity.ok(response);
        } catch (RuntimeException e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
        } catch (Exception e) {
            response.put("message", "System error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @PutMapping(value = "/{id}", consumes = {MediaType.MULTIPART_FORM_DATA_VALUE})
    public ResponseEntity<Map<String, Object>> updateMovie(
            @PathVariable UUID id,
            @RequestPart("movie") String movieJson,
            @RequestPart(value = "file", required = false) MultipartFile file
    ) {
        Map<String, Object> response = new HashMap<>();
        try {
            if (id == null) {
                response.put("message", "Movie ID is required");
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
            }

            ObjectMapper objectMapper = new ObjectMapper();
            objectMapper.registerModule(new JavaTimeModule());
            Movie movieDetails = objectMapper.readValue(movieJson, Movie.class);

            Movie updatedMovie = movieService.updateMovie(id, movieDetails, file);

            response.put("message", "Movie updated successfully!");
            response.put("data", updatedMovie);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            response.put("message", "Update error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteMovie(@PathVariable UUID id) {
        Map<String, Object> response = new HashMap<>();
        try {
            if (id == null) {
                response.put("message", "Movie ID is required");
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(response);
            }

            movieService.deleteMovie(id);

            response.put("message", "Movie deleted successfully!");
            return ResponseEntity.ok(response);
        } catch (RuntimeException e) {
            response.put("message", "Error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
        } catch (Exception e) {
            response.put("message", "System error: " + e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(response);
        }
    }
}