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
                <div className="relative w-full py-6 px-4 overflow-hidden border-b border-gray-900 pb-10">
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
                    <div className="relative max-w-4xl mx-auto flex flex-col md:flex-row gap-1 md:gap-10">
                        {/* Movie Poster Card */}
                        <div className="w-[150px] sm:w-[150px] md:w-[260px] flex-shrink-0 shadow-black/60">
                            <img
                                src={movie.posterUrl}
                                alt="Movie Poster"
                                className="w-full rounded-xl border border-white/10"
                            />

                        </div>

                        {/* Movie Content Details */}
                        <div className="flex-grow pt-2">
                            <div className="flex gap-3 mb-3 items-start">
                                <h3 className="text-xl md:text-2xl font-bold tracking-wider uppercase">{movie.movieName}</h3>
                                <span className="whitespace-nowrap border border-white text-white text-[16px] px-2 py-1 rounded-lg font-bold">{movie.selectedFormats.join(', ')}</span>
                            </div>

                            {/* Meta Info Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-0 md:gap-y-2 text-[14px] md:mb-6">
                                <div>
                                    <p className="mb-1.5">{movie.selectedGenres.map(g => g).join(", ")}</p>
                                    <p className="hidden md:block md:mb-1.5">Diễn viên: {movie.selectedActors.map(a => a).join(", ")}</p>
                                    <p className="mb-1.5 md:mb-0">Khởi chiếu: {new Date(movie.releaseDate).toLocaleDateString('vi-VN')}</p>
                                </div>
                                <div>
                                    <div className="flex gap-10 mb-1.5">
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
                            <p className="md:mt-3 text-red-600 text-[14px] italic">
                                Kiểm duyệt: T{movie.ageRating} - Phim được phổ biến đến người xem từ đủ {movie.ageRating} tuổi trở lên ({movie.ageRating}+).
                            </p>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-6 text-[14px] mt-2">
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
