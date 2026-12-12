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

/**
 * Date chips of the home page: today first (always, even when the admin configured no show date for it), then the
 * configured show dates after today, ascending and without duplicates. Past dates are left out.
 * @param {Array<{fullDate: string}>} configured chips built with formatShowDate
 */
export const homeShowDates = (configured, today = localDateString()) => {
    const list = Array.isArray(configured) ? configured.filter((d) => typeof d?.fullDate === 'string') : [];
    const todayChip = list.find((d) => d.fullDate === today) || formatShowDate(today);
    const seen = new Set([today]);
    const later = list
        .filter((d) => d.fullDate > today && !seen.has(d.fullDate) && seen.add(d.fullDate))
        .sort((a, b) => a.fullDate.localeCompare(b.fullDate));
    return [todayChip, ...later];
};
