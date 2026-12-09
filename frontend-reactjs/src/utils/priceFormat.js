/**
 * Showtime/room format ("2D", "IMAX", "LASER CINEMA") -> ticket_prices movieFormat enum
 * ("_2D", "IMAX", "LASER_CINEMA"). Only formats that start with a digit get the "_" prefix.
 */
export const toPriceFormat = (format) => {
    const value = String(format ?? '').trim().toUpperCase().replace(/\s+/g, '_');
    return /^\d/.test(value) ? `_${value}` : value;
};
