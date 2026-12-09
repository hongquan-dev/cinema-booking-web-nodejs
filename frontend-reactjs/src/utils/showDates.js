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
 * Show dates from today on, in their original order. When every date is in the past the last one is kept,
 * so the pages still have a date to display.
 * @param {Array<{fullDate: string}>} dates
 */
export const upcomingShowDates = (dates, today = localDateString()) => {
    if (!Array.isArray(dates) || dates.length === 0) return [];
    const upcoming = dates.filter((d) => d?.fullDate >= today);
    return upcoming.length > 0 ? upcoming : dates.slice(-1);
};
