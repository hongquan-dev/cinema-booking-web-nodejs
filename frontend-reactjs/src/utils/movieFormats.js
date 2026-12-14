/** Order in which a screening format is offered: the first available one is the default. Other formats come last. */
const FORMAT_PRIORITY = ['2D', '3D', 'IMAX'];
const rank = (format) => {
    const index = FORMAT_PRIORITY.indexOf(format);
    return index === -1 ? FORMAT_PRIORITY.length : index;
};

/**
 * GET /api/showtimes/grouped returns one entry per movie AND room type. The home page shows each movie once:
 * entries of the same movie are merged (first-seen order kept), formats sorted 2D, 3D, IMAX, then the others.
 * @param {Array<{movie: {id: string}, roomType: string}>} items
 * @returns {Array<{id: string, movie: object, formats: string[]}>} formats[0] is the default format
 */
export const groupByMovie = (items) => {
    const byMovie = new Map();
    for (const { movie, roomType } of Array.isArray(items) ? items : []) {
        if (!byMovie.has(movie.id)) byMovie.set(movie.id, { id: movie.id, movie, formats: [] });
        const { formats } = byMovie.get(movie.id);
        if (!formats.includes(roomType)) formats.push(roomType);
    }
    for (const { formats } of byMovie.values()) formats.sort((a, b) => rank(a) - rank(b));
    return [...byMovie.values()];
};
