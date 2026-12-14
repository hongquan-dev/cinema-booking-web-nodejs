import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { useLocation, } from 'react-router-dom';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ContentModal from '../../../components/user/common/ContentModal';
import TrailerButton from '../../../components/user/common/TrailerButton';

const MovieComingSoonPage = () => {
    const [isMovieDetailsOpen, setIsMovieDetailsOpen] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const { movie } = location.state;

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col client-layout">
            <HeaderClient />

            <main className="flex-grow">
                {/* HERO SECTION: Movie Banner with Blur Effect */}
                <div className="relative w-full px-4 pt-4 pb-6 md:pt-6 md:pb-10 overflow-hidden border-b border-gray-900">
                    {isMovieDetailsOpen && (
                        <ContentModal
                            title={"Chi tiết nội dung"}
                            message={movie.description}
                            onClose={() => setIsMovieDetailsOpen(false)}
                        />
                    )}
                    <div
                        className="absolute inset-0 bg-cover bg-center opacity-40 blur-xs scale-105"
                        style={{ backgroundImage: `url(${movie.posterUrl})`, height: '100%' }}
                    ></div>

                    {/* Content Wrapper */}
                    <div className="relative max-w-4xl mx-auto flex flex-row items-start gap-4 md:gap-10">
                        {/* Movie Poster Card */}
                        <div className="w-28 sm:w-40 md:w-65 shrink-0 shadow-black/60">
                            <img
                                src={movie.posterUrl}
                                alt="Movie Poster"
                                className="w-full rounded-xl border border-white/10"
                            />

                        </div>

                        {/* Movie Content Details */}
                        <div className="grow min-w-0 md:pt-2">
                            <div className="flex flex-wrap items-start md:items-center gap-2 md:gap-3 mb-2 md:mb-3">
                                <h3 className="text-base sm:text-xl md:text-2xl font-bold tracking-wider uppercase leading-snug">{movie.movieName}</h3>
                                <span className="whitespace-nowrap border border-white text-white text-xs md:text-[16px] px-1.5 md:px-2 py-0.5 md:py-1 rounded-md md:rounded-lg font-bold">{movie.selectedFormats.join(', ')}</span>
                            </div>

                            {/* Meta Info Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-0 md:gap-y-2 text-[13px] md:text-[14px] md:mb-6">
                                <div>
                                    <p className="mb-1.5">{movie.selectedGenres.map(g => g).join(", ")}</p>
                                    <p className="hidden md:block md:mb-1.5">Diễn viên: {movie.selectedActors.map(a => a).join(", ")}</p>
                                    <p className="mb-1.5 md:mb-0">Khởi chiếu: {new Date(movie.releaseDate).toLocaleDateString('vi-VN')}</p>
                                </div>
                                <div>
                                    <div className="flex flex-wrap gap-x-4 md:gap-x-10 mb-1.5">
                                        <span>{movie.selectedCountries.map(c => c).join(", ")}</span>
                                        <span>{movie.duration} phút</span>
                                    </div>
                                    <p className="hidden md:block">Đạo diễn: {movie.selectedDirectors.map(d => d).join(", ")}</p>
                                </div>
                            </div>

                            {/* Short Description */}
                            <div className="text-[14px] leading-relaxed max-w-3xl hidden md:block">
                                <p className="line-clamp-5">{movie.description}</p>
                            </div>

                            {/* Censorship Info */}
                            <p className="md:mt-3 text-red-600 text-[12px] md:text-[14px] italic">
                                Kiểm duyệt: T{movie.ageRating} - Phim được phổ biến đến người xem từ đủ {movie.ageRating} tuổi trở lên ({movie.ageRating}+).
                            </p>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-6 text-[13px] md:text-[14px] mt-2">
                                <button className="underline underline-offset-3 cursor-pointer" onClick={() => setIsMovieDetailsOpen(true)}>Chi tiết nội dung</button>
                                <TrailerButton movie={movie} />
                            </div>
                        </div>
                    </div>
                </div>

                <p className="text-gray-400 text-[14px] md:text-[17px] text-center mt-10 mb-10 italic underline-offset-3 underline decoration-gray-400 decoration-1 cursor-pointer" onClick={() => navigate('/showtimes')}>Hãy truy cập trang suất chiếu để xem lịch chiếu và đặt vé</p>
            </main>

            <Footer />
        </div>
    );
};

export default MovieComingSoonPage;
