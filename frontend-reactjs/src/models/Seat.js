export class SeatModel {
  constructor(data = {}) {
    this.id = data.id || null;
    this.roomId = data.roomId || null;
    this.rowIndex = data.rowIndex || 0;
    this.colIndex = data.colIndex || 0;
    this.seatNumber = data.seatNumber || "";
    this.seatType = data.seatType || "STANDARD";
    this.colorCode = data.colorCode || "#CBD5E1";
    this.extraPrice = data.extraPrice || 0;
    this.isActive = data.isActive !== undefined ? data.isActive : true;
    this.createdAt = data.createdAt ? new Date(data.createdAt) : null;
    this.updatedAt = data.updatedAt ? new Date(data.updatedAt) : null;
  }

  getDisplayName() {
    return this.seatNumber;
  }

  isAvailable() {
    return this.isActive;
  }
}
