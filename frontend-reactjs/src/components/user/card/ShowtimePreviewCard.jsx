import React from 'react';
import { useNavigate } from 'react-router-dom';

const ShowtimePreviewCard = ({ movie, showtimes, roomType, dateList }) => {
  const navigate = useNavigate();
  const formatTime = (isoString) => {
    const date = new Date(isoString);
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString) => {
    const [year, month, day] = dateString.split('-');
    return `${day}/${month}/${year}`;
  };

  const handleShowtimeClick = (showtimeId) => {
    navigate(`/booking/${showtimeId}`, {
      state: { dateList }
    });
  };

  return (
    <div className="cursor-pointer flex flex-row bg-[#111827] text-white rounded-xl overflow-hidden max-w-[850px] w-full border border-gray-800/50 shadow-lg mb-6 group">

      {/* Left: Poster - Responsive width */}
      <div className="w-[150px] h-[200px] sm:w-[200px] sm:h-full shrink-0 overflow-hidden">
        <img
          src={movie.posterUrl}
          alt={movie.movieName}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
        />
      </div>

      {/* Right: Info Section */}
      <div className="relative flex-1 p-3 sm:p-5 min-w-0">

        {/* Top Right Badge */}
        <div className="absolute top-3 right-3 sm:top-4 sm:right-5 px-1.5 sm:px-2 py-0.5 sm:py-1 border border-gray-600 rounded-md text-[10px] sm:text-[12px] font-bold text-gray-300">
          {roomType}
        </div>

        {/* Categories & Duration - Hidden on Mobile */}
        <div className="hidden sm:flex gap-4 text-[#6b7280] text-[14px]">
          <span>{movie.selectedGenres.join(', ')}</span>
          <span>{movie.duration} phút</span>
        </div>

        {/* Title */}
        <h2 className="text-[14px] sm:text-[16px] font-bold mt-0 sm:mt-2 tracking-wide uppercase leading-tight pr-14 sm:pr-16 sm:whitespace-normal">
          {movie.movieName} - <span className="text-red-500">T{movie.ageRating}</span>
        </h2>

        {/* Details List */}
        <div className="space-y-1 text-[12px] sm:text-[14px] mt-2">
          <p className="truncate"><span className="text-gray-400 font-medium">Xuất xứ:</span> <span>{movie.selectedCountries.join(', ')}</span></p>
          <p className="hidden sm:block"><span className="text-gray-400 font-medium">Khởi chiếu:</span> <span>{formatDate(movie.releaseDate)}</span></p>
        </div>

        {/* Red Warning Text */}
        <p className="text-[#ef4444] text-[10px] sm:text-[12px] leading-snug mt-2 sm:mt-3 italic line-clamp-2 sm:line-clamp-none">
          T{movie.ageRating} - Phim được phổ biến đến người xem từ đủ {movie.ageRating} tuổi trở lên.
        </p>

        {/* Showtimes Section */}
        <div>
          <h3 className="text-[12px] sm:text-[14px] font-bold mb-2 sm:mb-3 mt-4 sm:mt-6 uppercase tracking-wider border-l-2 border-red-600 pl-2">
            Lịch chiếu
          </h3>
          <div className="flex flex-wrap gap-2 sm:gap-3">
            {showtimes.map((st) => (
              <button
                key={st.id}
                onClick={() => handleShowtimeClick(st.id)}
                className="min-w-[55px] sm:min-w-[65px] py-1 sm:py-1.5 px-2 sm:px-3 border border-gray-500 rounded text-[11px] sm:text-[13px] font-semibold hover:bg-white hover:text-black transition-all duration-200 cursor-pointer active:scale-95"
              >
                {formatTime(st.startTime)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShowtimePreviewCard;