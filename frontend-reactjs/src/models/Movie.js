export class MovieModel {
  constructor(data = {}) {
    this.id = data.id || null;
    this.movieName = data.movieName || "";
    this.description = data.description || "";
    this.ageRating = data.ageRating;
    this.duration = data.duration;
    this.releaseDate = data.releaseDate || "";
    this.posterUrl = data.posterUrl || "";
    this.trailerUrl = data.trailerUrl || "";
    this.selectedGenres = data.selectedGenres || [];
    this.selectedFormats = data.selectedFormats || [];
    this.selectedLanguages = data.selectedLanguages || [];
    this.selectedDirectors = data.selectedDirectors || [];
    this.selectedActors = data.selectedActors || [];
    this.selectedCountries = data.selectedCountries || [];
    this.createdAt = data.createdAt ? new Date(data.createdAt) : null;
    this.updatedAt = data.updatedAt ? new Date(data.updatedAt) : null;
  }
}


