package com.example.cinema_booking_backend.dto.common;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public class MovieListResponse {
    public UUID id;
    public String movieName;
    public String posterUrl;
    public LocalDate releaseDate;
    public List<String> selectedGenres;
    public List<String> selectedFormats;
    public Integer duration;
    public LocalDateTime createdAt;

    public MovieListResponse() {};

    public MovieListResponse(UUID id, String movieName, String posterUrl, LocalDate releaseDate, List<String> selectedGenres, List<String> selectedFormat, Integer duration, LocalDateTime createdAt) {
        this.id = id;
        this.movieName = movieName;
        this.posterUrl = posterUrl;
        this.releaseDate = releaseDate;
        this.selectedGenres = selectedGenres;
        this.selectedFormats = selectedFormat;
        this.duration = duration;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getMovieName() { return movieName; }
    public void setMovieName(String movieName) { this.movieName = movieName; }

    public String getPosterUrl() { return posterUrl; }
    public void setPosterUrl(String posterUrl) { this.posterUrl = posterUrl; }

    public LocalDate getReleaseDate() { return releaseDate; }
    public void setReleaseDate(LocalDate releaseDate) { this.releaseDate = releaseDate; }

    public List<String> getSelectedGenres() { return selectedGenres; }
    public void setSelectedGenres(List<String> selectedGenres) { this.selectedGenres = selectedGenres; }

    public List<String> getSelectedFormats() { return selectedFormats; }
    public void setSelectedFormats(List<String> selectedFormats) { this.selectedFormats = selectedFormats; }

    public Integer getDuration() { return duration; }
    public void setDuration(Integer duration) { this.duration = duration; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
