export class ShowtimeModel {
  constructor(data = {}) {
    this.id = data.id || null;
    this.movie = data.movie || null;
    this.room = data.room || null;
    this.startTime = data.startTime ? new Date(data.startTime) : null;
    this.endTime = data.endTime ? new Date(data.endTime) : null;
    this.format = data.format || "";
    this.basePrice = data.basePrice || 0;
    this.createdAt = data.createdAt ? new Date(data.createdAt) : null;
    this.updatedAt = data.updatedAt ? new Date(data.updatedAt) : null;
  }

  calculateEndTime(movieDuration) {
    if (this.startTime && movieDuration) {
      const start = new Date(this.startTime);
      // EndTime = StartTime + Duration + 20 mins
      this.endTime = new Date(start.getTime() + (movieDuration + 20) * 60000);
      return this.endTime;
    }
    return null;
  }

  isFormatValid() {
    if (!this.movie || !this.room || !this.format) return false;

    const isMovieSupport = this.movie.selectedFormats.includes(this.format);
    const isRoomSupport = this.room.roomType === this.format;

    return isMovieSupport && isRoomSupport;
  }

  getTimeRangeLabel() {
    if (!this.startTime || !this.endTime) return "";

    const formatTime = (date) => {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    return `${formatTime(this.startTime)} - ${formatTime(this.endTime)}`;
  }
}