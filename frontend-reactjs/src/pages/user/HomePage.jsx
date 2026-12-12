import { useState, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination } from 'swiper/modules';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';

import 'swiper/css';
import 'swiper/css/pagination';

import HeaderClient from '../../components/user/navigation/HeaderClient';
import Footer from '../../components/user/navigation/Footer';
import MoviePreviewCard from '../../components/user/card/MoviePreviewCard';
import { bootstrapSession } from '../../auth/session';
import { getSession } from '../../auth/sessionStore';
import { ROLE_ADMIN } from '../../auth/authLogic';
import showtimeApi from '../../services/showtimeApi';
import movieApi from '../../services/movieApi';
import postApi from '../../services/postApi';
import movieShowDateApi from '../../services/movieShowDateApi';
import { formatShowDate, homeShowDates, localDateString, upcomingShowDates } from '../../utils/showDates';
import cinemaApi from '../../services/cinemaApi';
import Banner1 from '../../assets/banner/banner1.webp';
import Banner2 from '../../assets/banner/banner2.webp';
import Banner3 from '../../assets/banner/banner3.webp';
import Banner4 from '../../assets/banner/banner4.webp';
import Banner5 from '../../assets/banner/banner5.webp';
import Banner6 from '../../assets/banner/banner6.webp';
import Banner7 from '../../assets/banner/banner7.webp';
import Banner8 from '../../assets/banner/banner8.webp';

const HomePage = () => {
    /* Static Banner Data */
    const banners = [
        { id: 1, header: "ĐANG CHIẾU", title: "CÚ NHẢY DIỆU KÌ", subtitle: "Cảm hứng vươn tới những ước mơ", image: Banner1 },
        { id: 2, header: "SỰ KIỆN ĐANG DIỄN RA", title: "CINE TOUR \"TÀI\" TẠI NCC", subtitle: "Gặp gỡ và giao lưu cùng đoàn làm phim", image: Banner2 },
        { id: 3, header: "ĐANG CHIẾU", title: "QUỶ NHẬP TRÀNG 2", subtitle: "Nỗi kinh hoàng trở lại đậm chất tâm linh", image: Banner3 },
        { id: 4, header: "ĐANG CHIẾU", title: "TÀI", subtitle: "Góc khuất nghiệt ngã của những số phận", image: Banner4 },
        { id: 5, header: "ĐANG CHIẾU", title: "GREENLAND 2: DI CƯ", subtitle: "Cuộc chạy đua sinh tồn trước thảm họa toàn cầu", image: Banner5 },
        { id: 6, header: "KHUYẾN MÃI", title: "GIẢM GIÁ 15% CHO SINH VIÊN", subtitle: "Đồng giá vé cực ưu đãi mỗi ngày", image: Banner8 },
        { id: 7, header: "ĐANG CHIẾU", title: "THOÁT KHỎI TẬN THẾ", subtitle: "Hành trình sống còn đầy kịch tính", image: Banner6 },
        { id: 8, header: "ĐANG CHIẾU", title: "THỎ ƠI", subtitle: "Siêu quậy đổ bộ, khuấy đảo phòng vé", image: Banner7 },
    ];

    /* Banner Navigation Logic */
    const navigate = useNavigate();
    const [bannerIndex, setBannerIndex] = useState(0);
    const nextSlide = () => setBannerIndex((prev) => (prev === banners.length - 1 ? 0 : prev + 1));
    const prevSlide = () => setBannerIndex((prev) => (prev === 0 ? banners.length - 1 : prev - 1));

    useEffect(() => {
        const slideInterval = setInterval(nextSlide, 5000);
        return () => clearInterval(slideInterval);
    }, [bannerIndex]);

    // Vuốt ngang trên điện thoại để chuyển banner (nút mũi tên chỉ hiện khi rê chuột trên desktop)
    const [touchStartX, setTouchStartX] = useState(null);
    const handleBannerTouchEnd = (e) => {
        if (touchStartX === null) return;
        const deltaX = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(deltaX) > 40) (deltaX < 0 ? nextSlide : prevSlide)();
        setTouchStartX(null);
    };

    useEffect(() => {
        // The session is restored once per page load (refresh cookie + GET /api/users/me, see AuthSession);
        // the role comes from the server, never from localStorage (OWASP A01-10).
        let cancelled = false;
        const autoLogIn = async () => {
            await bootstrapSession();
            if (!cancelled && getSession().user?.role === ROLE_ADMIN) navigate('/admin/dashboard/overview');
        };

        autoLogIn();
        return () => { cancelled = true; };
    }, []);

    // today on the viewer's clock; the selected date chip (currentDate) starts on it
    const [today] = useState(() => localDateString());
    const [showDates, setShowDates] = useState([]);
    const [currentDate, setCurrentDate] = useState(null);
    const [cinemaId, setCinemaId] = useState("");

    // Date chips: today (always) then the later show dates configured by the admin, if any
    useEffect(() => {
        const fetchShowDates = async () => {
            let formattedDates = [];
            try {
                const res = await movieShowDateApi.getAll();
                if (res.data && res.data.length > 0) {
                    formattedDates = res.data.map(dateItem => formatShowDate(dateItem.showDate, dateItem.id));
                    // the showtime page reuses this list: past dates are left out
                    localStorage.setItem('movieShowDates', JSON.stringify(upcomingShowDates(formattedDates, today)));
                }
            } catch (error) {
                console.error("Error fetching show dates:", error);
            }
            const chips = homeShowDates(formattedDates, today);
            setShowDates(chips);
            setCurrentDate({ ...chips[0], active: true });
        };
        fetchShowDates();
    }, [today]);

    const handleDateClick = (date) => {
        if (date.fullDate !== currentDate?.fullDate) setCurrentDate({ ...date, active: true });
    };

    const [moviesWithShowtimes, setMoviesWithShowtimes] = useState([]);
    const [moviesComingSoon, setMoviesComingSoon] = useState([]);
    const [loading, setLoading] = useState(false);

    const handleMovieClick = (movie, roomType) => {
        navigate(`/booking/movie/${movie.id}`, { state: { cinemaId, roomType, currentDate } });
    };

    const handleMovieComingSoonClick = (movie) => {
        navigate(`/movie-coming-soon/${movie.id}`, { state: { movie } });
    };

    // Call API to get showtimes by cinema and date
    useEffect(() => {
        const fetchShowtimes = async () => {
            let currentCinemaId = cinemaId;

            if (!currentCinemaId) {
                try {
                    const cinemaRes = await cinemaApi.getOldestId();

                    if (cinemaRes.data) {
                        currentCinemaId = cinemaRes.data;
                        setCinemaId(currentCinemaId);
                    }
                } catch (error) {
                    console.error("Error fetching cinema id:", error);
                }
            }

            if (!currentCinemaId || !currentDate) return;
            setLoading(true);

            try {
                // Get showtimes by cinema and date
                const res = await showtimeApi.getGrouped(currentCinemaId, currentDate.fullDate);

                const formattedMovies = res.data.map(item => ({
                    id: `${item.movie.id}-${item.roomType}`,
                    movie: item.movie,
                    roomType: item.roomType,
                    showtimes: item.showtimes,
                }));

                setMoviesWithShowtimes(formattedMovies);
            } catch (error) {
                console.error("Error fetching showtimes:", error);
                setMoviesWithShowtimes([]);
            } finally {
                setLoading(false);
            }
        };

        fetchShowtimes();
    }, [cinemaId, currentDate]);

    // Call API to get movies coming soon (relative to today, not to the selected date chip)
    useEffect(() => {
        const fetchComingSoon = async () => {
            try {
                const res = await movieApi.getMovieComingSoon(today);

                setMoviesComingSoon(res.data);
            } catch (error) {
                console.error("Error fetching movies coming soon:", error);
            }
        };

        fetchComingSoon();
    }, [today]);

    /* Promotions & Events Logic */
    const [allPromotions, setAllPromotions] = useState([]);
    const [allEvents, setAllEvents] = useState([]);

    const itemsPerPagePromo = 3;
    const itemsPerPageEvent = 7;
    const [promoStep, setPromoStep] = useState(0);
    const [eventStep, setEventStep] = useState(0);

    const totalStepsPromo = Math.ceil(allPromotions.length / itemsPerPagePromo);
    const totalStepsEvent = Math.ceil(allEvents.length / itemsPerPageEvent);

    useEffect(() => {
        const fetchPosts = async () => {
            try {
                const promoRes = await postApi.getAll(1, 30, '', 'PUBLISHED', 'PROMOTION');
                setAllPromotions(promoRes.posts || []);

                const eventRes = await postApi.getAll(1, 28, '', 'PUBLISHED', 'NEWS');
                setAllEvents(eventRes.posts || []);
            } catch (error) {
                console.error("Error fetching posts:", error);
            }
        };
        fetchPosts();
    }, []);

    useEffect(() => {
        const interval = setInterval(() => {
            setPromoStep((prev) => {
                return totalStepsPromo > 0 ? (prev + 1) % totalStepsPromo : 0;
            });
            setEventStep((prev) => {
                return totalStepsEvent > 0 ? (prev + 1) % totalStepsEvent : 0;
            });
        }, 4000);

        return () => clearInterval(interval);
    }, [totalStepsPromo, totalStepsEvent]);

    const visiblePromos = allPromotions.slice(
        promoStep * itemsPerPagePromo,
        promoStep * itemsPerPagePromo + itemsPerPagePromo
    );

    const visibleEvents = allEvents.slice(
        eventStep * itemsPerPageEvent,
        eventStep * itemsPerPageEvent + itemsPerPageEvent
    );

    return (
        <div className="min-h-screen bg-[#060b11] flex flex-col text-white client-layout">
            <HeaderClient />

            {/* Hero Section */}
            <section
                className="relative w-full h-[220px] sm:h-[300px] md:h-[400px] lg:h-[550px] bg-gray-900 overflow-hidden group"
                onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
                onTouchEnd={handleBannerTouchEnd}
            >
                <div
                    className="flex w-full h-full transition-transform duration-700 ease-out"
                    style={{ transform: `translateX(-${bannerIndex * 100}%)` }}
                >
                    {banners.map((banner) => (
                        <div key={banner.id} className="w-full h-full shrink-0 relative">
                            <img src={banner.image} alt={banner.title} className="w-full h-full object-cover opacity-50" />
                            <div className="absolute inset-0 flex flex-col items-start justify-center px-6 sm:px-12 md:px-24 pb-6 md:pb-0">
                                <span className="text-red-500 font-bold tracking-[0.2em] mb-1.5 md:mb-2 text-[11px] sm:text-sm md:text-base uppercase md:whitespace-nowrap">{banner.header}</span>
                                <h1 className="text-[26px] sm:text-4xl md:text-6xl font-black mb-2 md:mb-4 uppercase tracking-tighter max-w-[85%] md:max-w-2xl leading-none md:whitespace-nowrap">{banner.title}</h1>
                                <p className="text-gray-300 text-sm sm:text-lg md:text-xl mb-4 md:mb-8 font-light italic md:whitespace-nowrap">"{banner.subtitle}"</p>
                            </div>
                        </div>
                    ))}
                </div>

                <button onClick={prevSlide} className="hidden md:block cursor-pointer absolute top-1/2 left-4 -translate-y-1/2 bg-black/30 hover:bg-black/60 p-3 rounded-full opacity-0 group-hover:opacity-100 transition-all z-20">
                    <FaChevronLeft size={24} />
                </button>
                <button onClick={nextSlide} className="hidden md:block cursor-pointer absolute top-1/2 right-4 -translate-y-1/2 bg-black/30 hover:bg-black/60 p-3 rounded-full opacity-0 group-hover:opacity-100 transition-all z-20">
                    <FaChevronRight size={24} />
                </button>

                <div className="absolute bottom-4 md:bottom-6 left-1/2 -translate-x-1/2 flex gap-2 z-20">
                    {banners.map((_, index) => (
                        <div
                            key={index}
                            onClick={() => setBannerIndex(index)}
                            className={`h-1 transition-all duration-300 cursor-pointer rounded-full ${bannerIndex === index ? "w-8 bg-red-600" : "w-4 bg-gray-500/50 hover:bg-gray-400"}`}
                        />
                    ))}
                </div>
                <div className="absolute bottom-0 w-full h-20 md:h-32 bg-gradient-to-t from-[#060b11] to-transparent z-10"></div>
            </section>

            {/* Main Content Section */}
            <main className="flex-grow max-w-7xl mx-auto pb-9 md:pb-5 pt-5 px-4 w-full">
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">

                    {/* LEFT SECTION */}
                    <div className="lg:col-span-4 overflow-hidden">
                        {/* 1. Movies are showing section */}
                        <div className="flex items-center justify-between mb-6 px-4 lg:px-0">
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 bg-red-500 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.5)]"></div>
                                <h2 className="text-lg md:text-xl font-bold tracking-tight text-white">
                                    Phim {currentDate?.fullDate === today ? 'hôm nay' : `ngày ${currentDate?.display ?? ''}`}
                                </h2>
                            </div>

                            <p className="text-[13px] md:text-[14px] text-gray-200 hover:text-red-500 underline underline-offset-4 cursor-pointer transition-colors duration-300 italic md:mr-2 shrink-0"
                                onClick={() => navigate('/showtimes')}>
                                Xem tất cả
                            </p>
                        </div>

                        {/* Date selector: today + the next show dates (scrolls sideways on phones) */}
                        {showDates.length > 0 && (
                            <div className="flex gap-2 md:gap-3 mb-6 px-4 lg:px-0 overflow-x-auto no-scrollbar">
                                {showDates.map((date) => {
                                    const isActive = currentDate?.fullDate === date.fullDate;
                                    return (
                                        <button
                                            key={date.fullDate}
                                            type="button"
                                            onClick={() => handleDateClick(date)}
                                            aria-pressed={isActive}
                                            className={`shrink-0 cursor-pointer px-3 py-1.5 rounded-lg text-center transition-all active:scale-95 ${isActive
                                                ? "bg-gradient-to-r from-red-700 to-red-500 text-white shadow-lg shadow-red-900/40 border border-red-400"
                                                : "bg-transparent border border-gray-800 text-gray-400 hover:bg-gray-800 hover:text-white"
                                                }`}
                                        >
                                            <span className="block text-[11px] md:text-xs font-medium">{date.fullDate === today ? 'Hôm nay' : date.weekday}</span>
                                            <span className="block text-sm font-semibold">{date.day}/{date.month.replace('Th. ', '')}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {moviesWithShowtimes.length > 0 ? (
                            <>
                                {/* Card Grid for desktop */}
                                <div className="hidden lg:grid lg:grid-cols-4 gap-x-5 gap-y-10">
                                    {moviesWithShowtimes.map((item) => (
                                        <MoviePreviewCard key={item.id} movie={item.movie} roomType={item.roomType} onClick={() => handleMovieClick(item.movie, item.roomType)} paddingBottom="" />
                                    ))}
                                </div>

                                {/* Card Slider with Dots */}
                                <div className="mb-5 px-4 lg:px-0 lg:mb-0 lg:hidden">
                                    <Swiper
                                        modules={[Pagination]}
                                        pagination={{ clickable: true }}
                                        spaceBetween={12}
                                        slidesPerView={1.6}
                                        breakpoints={{
                                            340: { slidesPerView: 2.1 },
                                            480: { slidesPerView: 2.4 },
                                            640: { slidesPerView: 2.8 },
                                            768: { slidesPerView: 3.2 },
                                            900: { slidesPerView: 3.5 },
                                            1024: { slidesPerView: 4, spaceBetween: 20, allowTouchMove: false },
                                            1280: { slidesPerView: 4.5, spaceBetween: 24, allowTouchMove: false },
                                            1536: { slidesPerView: 5, spaceBetween: 30, allowTouchMove: false }
                                        }}
                                        className="movie-swiper pb-12"
                                    >
                                        {moviesWithShowtimes.map((item) => (
                                            <SwiperSlide key={item.id}>
                                                <MoviePreviewCard movie={item.movie} roomType={item.roomType} onClick={() => handleMovieClick(item.movie, item.roomType)} />
                                            </SwiperSlide>
                                        ))}
                                    </Swiper>
                                </div>
                            </>
                        ) : (
                            <div className="flex justify-center items-center py-5 lg:py-10 text-gray-500 italic text-sm border border-dashed border-gray-800 rounded-xl mb-5 mx-4 lg:mx-0">
                                Hiện không có suất chiếu nào phù hợp.
                            </div>
                        )}


                        {/* 2. Movies are coming soon section */}
                        <div className="flex items-center justify-between mb-6 mt-0 border-t border-gray-700 pt-5 px-4 lg:px-0 lg:mt-10">
                            <div className="flex items-center gap-2">
                                <div className="w-4 h-4 bg-red-500 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.5)]"></div>
                                <h2 className="text-lg md:text-xl font-bold tracking-tight text-white">Phim sắp chiếu</h2>
                            </div>
                        </div>

                        {moviesComingSoon.length > 0 ? (
                            <>
                                {/* Card Grid for desktop */}
                                <div className="hidden lg:grid lg:grid-cols-4 gap-x-5 gap-y-10 lg:mb-7">
                                    {moviesComingSoon.map((movie) => (
                                        <MoviePreviewCard key={movie.id} movie={movie} roomType={movie.selectedFormats.join(', ')} onClick={() => handleMovieComingSoonClick(movie)} paddingBottom="" />
                                    ))}
                                </div>

                                {/* Card Slider with Dots */}
                                <div className="px-4 lg:px-0 lg:hidden">
                                    <Swiper
                                        modules={[Pagination]}
                                        pagination={{ clickable: true }}
                                        spaceBetween={12}
                                        slidesPerView={1.6}
                                        breakpoints={{
                                            340: { slidesPerView: 2.1 },
                                            480: { slidesPerView: 2.4 },
                                            640: { slidesPerView: 2.8 },
                                            768: { slidesPerView: 3.2 },
                                            900: { slidesPerView: 3.5 },
                                            1024: { slidesPerView: 4, spaceBetween: 20, allowTouchMove: false },
                                            1280: { slidesPerView: 4.5, spaceBetween: 24, allowTouchMove: false },
                                            1536: { slidesPerView: 5, spaceBetween: 30, allowTouchMove: false }
                                        }}
                                        className="movie-swiper pb-12"
                                    >
                                        {moviesComingSoon.map((movie) => (
                                            <SwiperSlide key={movie.id}>
                                                <MoviePreviewCard movie={movie} onClick={() => handleMovieComingSoonClick(movie)} />
                                            </SwiperSlide>
                                        ))}
                                    </Swiper>
                                </div>
                            </>
                        ) : (
                            <div className="flex justify-center items-center py-5 lg:py-10 text-gray-500 italic text-sm border border-dashed border-gray-800 rounded-xl mb-5 mx-4 lg:mx-0">
                                Hiện không có phim sắp chiếu nào.
                            </div>
                        )}

                    </div>

                    {/* RIGHT SECTION: Promotions & Events */}
                    <div className="lg:col-span-1 px-4 lg:px-0">
                        <div className="flex flex-col gap-10">

                            {/* SECTION 1: Promotions */}
                            <div>
                                <div className="flex items-center justify-between mb-6">
                                    <div className="flex items-center gap-2">
                                        <div className="w-1 h-6 bg-red-600"></div>
                                        <h2 className="text-lg font-bold tracking-tight text-white">Khuyến mãi</h2>
                                        <span className="text-[11px] md:text-xs text-gray-400 font-light italic tracking-wider block min-[700px]:hidden underline underline-offset-2">
                                            (Lướt để xem thêm)
                                        </span>
                                    </div>
                                    {/* Indicator dots */}
                                    <div className="flex gap-1">
                                        {[...Array(totalStepsPromo)].map((_, i) => (
                                            <div
                                                key={i}
                                                className={`w-1.5 h-1.5 rounded-full transition-all ${promoStep === i ? "bg-red-600 w-3" : "bg-gray-600"}`}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {allPromotions.length > 0 ? (
                                    <div className="flex flex-row lg:flex-col gap-4 overflow-x-auto lg:overflow-x-visible no-scrollbar pb-2 lg:pb-0">
                                        {visiblePromos.map((item) => (
                                            <div
                                                key={item.id}
                                                onClick={() => navigate(`/promotion/${item.id}`)}
                                                className="shrink-0 min-w-[200px] md:min-w-[220px] lg:min-w-full group cursor-pointer overflow-hidden rounded-xl border border-gray-800 bg-[#111827] animate-fadeIn"
                                            >
                                                <img
                                                    src={item.thumbnailUrl}
                                                    alt="promotion"
                                                    className="w-full h-30 md:h-32 lg:h-32 object-cover transition-all duration-700 group-hover:scale-110 opacity-80 group-hover:opacity-100"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex justify-center items-center py-5 text-gray-500 italic text-sm border border-dashed border-gray-800 rounded-xl">
                                        Không có khuyến mãi nào.
                                    </div>
                                )}
                            </div>

                            {/* SECTION 2: Events */}
                            <div className="sticky top-24">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2">
                                        <div className="w-1 h-6 bg-blue-600"></div>
                                        <h2 className="text-lg font-bold tracking-tight text-white">Sự kiện</h2>
                                        <span className="text-[11px] md:text-xs text-gray-400 font-light italic tracking-wider block min-[700px]:hidden underline underline-offset-2">
                                            (Lướt để xem thêm)
                                        </span>
                                    </div>
                                    {/* Indicator dots */}
                                    <div className="flex gap-1">
                                        {[...Array(totalStepsEvent)].map((_, i) => (
                                            <div
                                                key={i}
                                                className={`w-1.5 h-1.5 rounded-full transition-all ${eventStep === i ? "bg-blue-600 w-3" : "bg-gray-600"}`}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {allEvents.length > 0 ? (
                                    <div className="flex flex-row lg:flex-col gap-4 overflow-x-auto lg:overflow-x-visible no-scrollbar pb-2 lg:pb-0">
                                        {visibleEvents.map((item) => (
                                            <div
                                                key={item.id}
                                                onClick={() => navigate(`/news/${item.id}`)}
                                                className="shrink-0 min-w-[200px] md:min-w-[220px] lg:min-w-full group cursor-pointer overflow-hidden rounded-xl border border-gray-800 bg-[#111827] animate-fadeIn"
                                            >
                                                <img
                                                    src={item.thumbnailUrl}
                                                    alt="event"
                                                    className="w-full h-30 md:h-32 lg:h-32 object-cover transition-all duration-700 group-hover:scale-110 opacity-80 group-hover:opacity-100"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex justify-center items-center py-5 text-gray-500 italic text-sm border border-dashed border-gray-800 rounded-xl">
                                        Không có sự kiện nào.
                                    </div>
                                )}
                            </div>

                        </div>
                    </div>

                </div>
            </main>

            <Footer />

            {/* Custom CSS for Swiper pagination bullets */}
            <style>{`
                /* Target pagination dots for Movie Swiper specifically */
                .movie-swiper .swiper-pagination {
                    bottom: 0px !important;
                }
                .movie-swiper .swiper-pagination-bullet {
                    background: #4b5563 !important;
                    opacity: 1;
                    width: 8px;
                    height: 8px;
                }
                .movie-swiper .swiper-pagination-bullet-active {
                    background: #dc2626 !important;
                    width: 10px !important;
                    border-radius: 4px !important;
                }
                /* Hide pagination dots on Large screens (Desktop) where grid is static */
                @media (min-width: 1024px) {
                    .movie-swiper .swiper-pagination {
                        display: none !important;
                    }
                    .movie-swiper {
                        padding-bottom: 0 !important;
                    }
                }
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(5px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .animate-fadeIn {
                    animation: fadeIn 0.6s ease-out forwards;
                }
            `}</style>
        </div>
    );
};

export default HomePage;
