/** Today's date on the viewer's clock as "YYYY-MM-DD" (not UTC, which is still yesterday before 07:00 in Vietnam). */
export const localDateString = (now = new Date()) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/**
 * "YYYY-MM-DD" -> the date chip used by the home/showtime pages. Parsed as a local calendar date
 * (new Date("YYYY-MM-DD") is UTC midnight, which is the previous day west of UTC).
 */
export const formatShowDate = (fullDate, id = null) => {
    const [y, m, d] = fullDate.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const day = String(d).padStart(2, '0');
    const month = String(m).padStart(2, '0');
    return {
        id,
        month: `Th. ${month}`,
        day,
        weekday: WEEKDAYS[date.getDay()],
        fullDate,
        display: `${day}-${month}-${y}`,
        active: false,
    };
};

/**
 * Date chips from the show dates the admin configured (rows of GET /api/admin/movie-show-dates): ascending and
 * without duplicates. Deliberately not compared with today: the client pages show exactly what the admin entered,
 * and the admin keeps the list up to date. The home page uses the first one, the showtime page lists them all.
 * @param {Array<{id: string, showDate: string}>} rows
 */
export const configuredShowDates = (rows) => {
    const byDate = new Map();
    for (const row of Array.isArray(rows) ? rows : []) {
        if (typeof row?.showDate === 'string' && !byDate.has(row.showDate)) {
            byDate.set(row.showDate, formatShowDate(row.showDate, row.id));
        }
    }
    return [...byDate.values()].sort((a, b) => a.fullDate.localeCompare(b.fullDate));
};
