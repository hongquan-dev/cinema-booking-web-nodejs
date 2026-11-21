export class RoomModel {
  constructor(data = {}) {
    this.id = data.id || null;
    this.cinemaId = data.cinemaId || null;
    this.name = data.name || "";
    this.roomType = data.roomType || "";
    this.rowsCount = data.rowsCount || 0;
    this.colsCount = data.colsCount || 0;
    this.totalSeats = data.totalSeats || this.rowsCount * this.colsCount || 0;
    this.createdAt = data.createdAt ? new Date(data.createdAt) : null;
    this.updatedAt = data.updatedAt ? new Date(data.updatedAt) : null;
  }

  getCapacityLabel() {
    return `${this.totalSeats} ghế (${this.rowsCount}x${this.colsCount})`;
  }

  isValidLayout() {
    return this.rowsCount > 0 && this.colsCount > 0;
  }
}
