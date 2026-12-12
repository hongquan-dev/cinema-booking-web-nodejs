const MoviePreviewCard = ({ movie, roomType = "", paddingBottom = 'pb-8', onClick }) => {
    if (!movie) return null;

    return (
        <div className={`group cursor-pointer w-full max-w-[280px] mx-auto ${paddingBottom}`} onClick={() => onClick(movie, roomType)}>

            {/* Poster Section: Fixed aspect ratio 3:4 */}
            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl shadow-lg border border-gray-800/50">
                <img
                    src={movie.posterUrl}
                    alt={movie.movieName}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />

                <div className="absolute top-2 right-2 z-10">
                    <span className="bg-black/75 text-gray-100 text-[10px] md:text-[12px] font-bold px-1.5 md:px-2 py-0.5 md:py-1 rounded shadow-md backdrop-blur-sm border border-white/20 uppercase">
                        {roomType}
                    </span>
                </div>
            </div>

            {/* Info Section: Genres, Date and Title */}
            <div className="mt-2 md:mt-3 space-y-1 px-0.5 md:px-1">
                {/* Meta data row */}
                <div className="flex justify-between items-center text-gray-500 text-[11px] sm:text-[12px] md:text-[14px] font-normal gap-1">
                    <span className="truncate mr-2">
                        {movie.selectedGenres ? movie.selectedGenres.join(', ') : 'Thể loại'}
                    </span>
                    <span className="shrink-0">{new Date(movie.releaseDate).toLocaleDateString('vi-VN')}</span>
                </div>

                {/* Movie Title: Limits to 2 lines to maintain grid alignment */}
                <h3 className="text-white text-[13px] sm:text-[14px] md:text-[16px] font-bold leading-snug uppercase tracking-tight line-clamp-2 transition-colors">
                    {movie.movieName} - T{movie.ageRating}
                </h3>
            </div>
        </div>
    );
};

export default MoviePreviewCard;