export class TicketPriceModel {
  constructor(data = {}) {
    this.id = data.id || null;
    this.seatType = data.seatType || "";
    this.movieFormat = data.movieFormat || "";
    this.dayType = data.dayType || "";
    this.startRange = data.startRange || "08:00";
    this.endRange = data.endRange || "23:00";
    this.customerType = data.customerType || "";
    this.ticketPrice = data.ticketPrice || 0;
    this.description = data.description || "";
    this.createdAt = data.createdAt ? new Date(data.createdAt) : null;
    this.updatedAt = data.updatedAt ? new Date(data.updatedAt) : null;
  }

  isTimeInRange(checkTime) {
    return checkTime >= this.startRange && checkTime <= this.endRange;
  }
}
