export class CinemaModel {
  constructor(data = {}) {
    this.id = data.id || null;

    this.name = data.name || "";
    this.address = data.address || "";
    this.phoneNumber = data.phoneNumber || "";

    this.createdAt = data.createdAt ? new Date(data.createdAt) : null;
    this.updatedAt = data.updatedAt ? new Date(data.updatedAt) : null;
  }

  getFormattedPhone() {
    return this.phoneNumber || "No contact info";
  }
}
