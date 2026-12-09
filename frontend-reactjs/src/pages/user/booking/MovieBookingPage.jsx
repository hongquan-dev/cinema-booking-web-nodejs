import React from 'react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { useLocation, useParams } from 'react-router-dom';
import { useMemo, useState, useEffect } from 'react';
import showtimeApi from '../../../services/showtimeApi';
import { useNavigate } from 'react-router-dom';
import useNotification from '../../../hooks/useNotification';
import usePendingOrder from '../../../hooks/usePendingOrder';
import bookingApi from '../../../services/bookingApi';
import ContentModal from '../../../components/user/common/ContentModal';
import ticketPriceApi from '../../../services/ticketPriceApi';
import { toPriceFormat } from '../../../utils/priceFormat';
import defaultMoviePoster from '../../../assets/default_movie_poster.jpg';

const MovieBookingPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { notify, NotificationComponent } = useNotification();
    const { movieId } = useParams();

    const [movie, setMovie] = useState(null);
    const [showtimes, setShowtimes] = useState([]);
    const [selectedShowtime, setSelectedShowtime] = useState(null);
    const [loading, setLoading] = useState(false);
    const [isMovieDetailsOpen, setIsMovieDetailsOpen] = useState(false);
    const [timeLeft, setTimeLeft] = useState(600);

    const [seats, setSeats] = useState([]);
    const [selectedSeats, setSelectedSeats] = useState([]);
    const [priceMap, setPriceMap] = useState({ STANDARD: 0, VIP: 0, SWEETBOX: 0 });

    const currentDate = location.state?.currentDate;
    const cinemaId = location.state?.cinemaId;
    const roomType = location.state?.roomType;

    const totalPrice = selectedSeats.reduce((sum, s) => sum + s.price, 0);
    // tăng để tải lại sơ đồ ghế (sau khi hủy đơn chờ thanh toán, các ghế của đơn đó được trả lại)
    const [seatReload, setSeatReload] = useState(0);
    const { pendingOrder, openPendingOrderDialog, PendingOrderDialogElement } = usePendingOrder({
        onCancelled: () => {
            setSelectedSeats([]);
            setSeatReload(n => n + 1);
        }
    });

    // Call API to get showtimes, movie details
    useEffect(() => {
        const fetchShowtimes = async () => {
            if (!movieId || !cinemaId || !currentDate?.fullDate || !roomType) return;

            try {
                setLoading(true);
                const response = await showtimeApi.getShowtimesByMovie(
                    cinemaId,
                    movieId,
                    roomType,
                    currentDate.fullDate
                );

                const data = response.data;
                setMovie(data.movie);
                setShowtimes(data.showtimes);

                if (data.showtimes && data.showtimes.length > 0) {
                    setSelectedShowtime(data.showtimes[0]);
                }
            } catch (error) {
                console.error("Error fetching showtimes:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchShowtimes();
    }, [movieId, cinemaId, currentDate, roomType]);

    // Call API to get seat layout
    useEffect(() => {
        const fetchSeatLayout = async () => {
            try {
                setLoading(true);
                const seatRes = await bookingApi.getSeatLayout(selectedShowtime.id);

                setSeats(seatRes.seats);
            } catch (error) {
                console.error("Error fetching seat layout:", error);
            } finally {
                setLoading(false);
            }
        };

        if (selectedShowtime) fetchSeatLayout();
    }, [selectedShowtime, seatReload]);

    React.useEffect(() => {
        if (timeLeft <= 0) {
            const timeoutAction = async () => {
                await notify("Cảnh báo", "Phiên đặt vé đã hết hạn", "warning");
                navigate('/showtime');
            };
            timeoutAction();
            return;
        }

        const timer = setInterval(() => {
            setTimeLeft(prev => prev - 1);
        }, 1000);

        return () => clearInterval(timer);
    }, [timeLeft, navigate]);

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const formatStartTime = (isoString) => {
        if (!isoString) return "";
        const date = new Date(isoString);
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    };

    const groupedSeats = useMemo(() => {
        if (!seats || seats.length === 0) return [];

        const groups = seats.reduce((acc, seat) => {
            const row = seat.rowIndex;
            if (!acc[row]) acc[row] = [];
            acc[row].push(seat);
            return acc;
        }, {});

        Object.values(groups).forEach(row => {
            row.sort((a, b) => a.colIndex - b.colIndex);
        });

        return Object.values(groups);
    }, [seats]);

    const handleSeatClick = (seat) => {
        if (seat.reserved) return;
        // Một tài khoản chỉ giữ được một đơn chờ thanh toán: báo trước khi cho chọn ghế mới
        if (pendingOrder) {
            openPendingOrderDialog();
            return;
        }

        setSelectedSeats(prev => {
            const isSelected = prev.find(s => s.id === seat.id);
            if (isSelected) {
                return prev.filter(s => s.id !== seat.id);
            } else {
                const price = priceMap[seat.seatType] || 0;
                return [...prev, { ...seat, price }];
            }
        });
    };

    const handleConfirmBooking = async () => {
        if (await openPendingOrderDialog()) return;
        const response = await showtimeApi.getById(selectedShowtime.id);

        navigate('/payment', {
            state: {
                showtime: response.data,
                selectedSeats: selectedSeats,
                totalPrice: totalPrice
            }
        });
    };

    const getDayType = (dateString) => {
        const date = new Date(dateString);
        const day = date.getDay();
        if (day === 0 || day === 5 || day === 6) {
            return 'WEEKEND';
        }
        return 'WEEKDAY';
    };

    useEffect(() => {
        const fetchPrices = async () => {
            if (!selectedShowtime) return;

            try {
                const dayType = getDayType(selectedShowtime.startTime);
                const movieFormat = toPriceFormat(selectedShowtime.format);
                const startTimeStr = formatStartTime(selectedShowtime.startTime);

                const seatTypes = ['STANDARD', 'VIP', 'SWEETBOX'];
                const pricePromises = seatTypes.map(type =>
                    ticketPriceApi.calculate({
                        movieFormat,
                        seatType: type,
                        dayType,
                        customerType: 'ADULT',
                        startTime: startTimeStr
                    })
                );

                const responses = await Promise.all(pricePromises);

                const newPrices = {};
                seatTypes.forEach((type, index) => {
                    newPrices[type] = responses[index].ticketPrice;
                });

                setPriceMap(newPrices);
            } catch (error) {
                console.error("Error when fetching ticket prices:", error);
            }
        };

        fetchPrices();
    }, [selectedShowtime]);

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col client-layout">
            {NotificationComponent}
            {PendingOrderDialogElement}

            <HeaderClient />

            <main className="grow">
                {/* HERO SECTION: Movie Banner with Blur Effect */}
                <div className="relative w-full py-6 px-4 overflow-hidden border-b border-gray-900 pb-10">
                    {isMovieDetailsOpen && (
                        <ContentModal
                            title="Chi tiết nội dung"
                            message={movie?.description || 'Không có mô tả'}
                            onClose={() => setIsMovieDetailsOpen(false)}
                        />
                    )}

                    {/* Blurred Background Layer */}
                    <div
                        className="absolute inset-0 bg-cover bg-center opacity-40 blur-xs scale-105"
                        style={{ backgroundImage: `url(${movie?.posterUrl || defaultMoviePoster})`, height: '100%' }}
                    ></div>

                    {/* Content Wrapper */}
                    <div className="relative max-w-4xl mx-auto flex flex-col md:flex-row gap-1 md:gap-10">
                        {/* Movie Poster Card */}
                        <div className="w-37.5 sm:w-37.5 md:w-65 shrink-0 shadow-black/60">
                            <img
                                src={movie?.posterUrl || defaultMoviePoster}
                                alt="Movie Poster"
                                className="w-full rounded-xl border border-white/10"
                            />

                        </div>

                        {/* Movie Content Details */}
                        <div className="grow pt-2">
                            <div className="flex items-center gap-3 mb-3">
                                <h3 className="text-xl md:text-2xl font-bold tracking-wider uppercase">{movie?.movieName || 'Tên phim'}</h3>
                                <span className="border border-white text-white text-[16px] px-2 py-1 rounded-lg font-bold">{roomType}</span>
                            </div>

                            {/* Meta Info Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-0 md:gap-y-2 text-[14px] md:mb-6">
                                <div>
                                    <p className="mb-1.5">{movie?.selectedGenres?.map(g => g).join(", ") || 'Thể loại'}</p>
                                    <p className="hidden md:block md:mb-1.5">Diễn viên: {movie?.selectedActors?.map(a => a).join(", ") || 'Diễn viên'}</p>
                                </div>
                                <div>
                                    <div className="flex gap-10 mb-1.5">
                                        <span>{movie?.selectedCountries?.map(c => c).join(", ") || 'Quốc gia'}</span>
                                        <span>{movie?.duration || 'Thời lượng'} phút</span>
                                    </div>
                                    <p className="hidden md:block">Đạo diễn: {movie?.selectedDirectors?.map(d => d).join(", ") || 'Đạo diễn'}</p>
                                </div>
                            </div>

                            {/* Short Description */}
                            <div className="text-[14px] leading-relaxed max-w-3xl hidden md:block">
                                <p className="line-clamp-5">{movie?.description || 'Mô tả phim'}</p>
                            </div>

                            {/* Censorship Info */}
                            <p className="md:mt-3 text-red-600 text-[14px] italic">
                                Kiểm duyệt: T{movie?.ageRating || 'Độ tuổi'} - Phim được phổ biến đến người xem từ đủ {movie?.ageRating || 'Độ tuổi'} tuổi trở lên ({movie?.ageRating || 'Độ tuổi'}+).
                            </p>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-6 text-[14px] mt-2">
                                <button className="underline underline-offset-3 cursor-pointer" onClick={() => setIsMovieDetailsOpen(true)}>Chi tiết nội dung</button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* DATE SELECTOR SECTION */}
                <div className="bg-[#10141b] flex justify-center">
                    <div className="flex overflow-x-auto no-scrollbar">
                        <button
                            className={`flex flex-col items-center justify-center w-20 py-3 transition-all ${currentDate.active
                                ? "bg-[#e51932] text-white shadow-[inset_0_0_10px_rgba(0,0,0,0.2)]"
                                : "text-white"
                                }`}
                        >
                            <span className="text-[12px] mb-1">{currentDate.month}</span>
                            <span className="text-xl font-bold leading-none mb-1">{currentDate.day}</span>
                            <span className="text-[12px] font-medium">{currentDate.weekday}</span>
                        </button>
                    </div>
                </div>

                {/* TIME SELECTOR SECTION */}
                <div className="bg-[#0b1119] py-5 border-b border-gray-900/50">
                    <div className="max-w-4xl mx-auto px-4">
                        <div className="flex flex-wrap justify-center gap-4 md:gap-8">
                            {showtimes.map((item) => {
                                const isActive = selectedShowtime === item;
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => setSelectedShowtime(item)}
                                        className={`
                                            min-w-25 md:min-w-35 py-1 md:py-2 rounded-full border text-[14px] md:text-[14px] font-bold transition-all duration-300 cursor-pointer
                                            ${isActive
                                                ? "bg-white text-black border-white shadow-[0_0_20px_rgba(255,255,255,0.2)] scale-105"
                                                : "bg-transparent text-gray-400 border-gray-800 hover:border-gray-600 hover:text-white"
                                            }
                                        `}
                                    >
                                        {formatStartTime(item.startTime)}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* AREA FOR SEAT MAP (Pending implementation) */}
                <div className="max-w-5xl mx-auto flex flex-col items-center">

                    {/* Showtime and Time Left Info */}
                    <div className="w-full max-w-5xl mx-auto px-4 py-2 md:py-4 flex justify-between items-center border-b border-gray-800/50 mb-4">
                        <div className="flex items-center gap-2">
                            <span className="text-[14px] md:text-[16px]">Giờ chiếu:</span>
                            <span className="text-white font-semibold text-[14px] md:text-[16px]">{selectedShowtime ? formatStartTime(selectedShowtime.startTime) : ""}</span>
                        </div>

                        <div className="flex items-center gap-3 border border-red-500/50 bg-red-500/5 px-4 py-2 rounded-xl">
                            <span className="hidden md:block md:text-[16px] whitespace-nowrap">Thời gian chọn ghế:</span>
                            <span className="font-mono font-bold text-[14px] md:text-[16px]">
                                {formatTime(timeLeft)}
                            </span>
                        </div>
                    </div>

                    {/* Screen */}
                    <div className="w-full max-w-2xl mb-15 px-4">
                        <h2 className="text-center text-white font-bold text-lg mb-4 tracking-wider">
                            {selectedShowtime?.roomName}
                        </h2>
                        <div className="h-1.5 bg-linear-to-r from-transparent via-orange-500 to-transparent shadow-[0_0_15px_rgba(249,115,22,0.8)]"></div>
                        <p className="text-center text-gray-500 text-[10px] mt-2 tracking-[0.4em] uppercase">Màn hình</p>
                    </div>

                    {/* Dynamic Seat Map */}
                    <div className="flex flex-col gap-3 mb-10 overflow-x-auto w-full no-scrollbar items-center p-1">
                        {groupedSeats.map((row, rIdx) => (
                            <div key={rIdx} className="flex gap-2 min-w-max">
                                {row.map((seat) => {
                                    const isSelected = selectedSeats.find(s => s.id === seat.id);

                                    const staticColor = seat.seatType === "VIP" ? "#f97316" : "#2d343c";

                                    return (
                                        <button
                                            key={seat.id}
                                            disabled={seat.reserved}
                                            onClick={() => handleSeatClick(seat)}
                                            style={{
                                                backgroundColor: seat.reserved ? '#1a1d23' : (isSelected ? '#3b82f6' : staticColor),
                                            }}
                                            className={`
                                                w-8 h-8 md:w-10 md:h-10 rounded-md flex items-center justify-center
                                                text-[10px] md:text-xs font-bold transition-all duration-200
                                                ${seat.reserved ? 'cursor-not-allowed opacity-20 grayscale' : 'hover:scale-110 active:scale-95 cursor-pointer'}
                                                ${isSelected ? 'ring-1 ring-white shadow-[0_0_10px_#3b82f6]' : ''}
                                            `}
                                        >
                                            {seat.reserved ? 'X' : seat.seatNumber}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap justify-center gap-3 md:gap-6 text-[12px] text-gray-400 mb-10 border-t border-gray-800 pt-4 w-full">
                        <div className="flex items-center gap-2">
                            <div className="w-4.5 h-4.5 bg-[#2d343c] rounded-sm"></div><span>Ghế thường</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4.5 h-4.5 bg-[#f97316] rounded-sm"></div><span>Ghế VIP</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4.5 h-4.5 bg-[#3b82f6] rounded-sm shadow-[0_0_5px_#3b82f6]"></div><span>Ghế bạn chọn</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-4.5 h-4.5 bg-[#1a1d23] opacity-40 rounded-sm flex items-center justify-center text-[8px]">X</div><span>Đã bán</span>
                        </div>
                    </div>

                    {/* Temporary Payment Bar */}
                    <div className="w-full px-10">
                        <div className="w-full bg-[#10141b] p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-6 border border-gray-800 mb-11">
                            <div className="text-center md:text-left">
                                <p className="text-sm text-gray-400 mb-1">Ghế đã chọn:</p>
                                <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                                    {selectedSeats.length > 0 ? selectedSeats.map(s => (
                                        <span key={s.id} className="text-white font-bold bg-gray-800 px-2 py-1 rounded text-xs">
                                            {s.seatNumber}
                                        </span>
                                    )) : <span className="text-gray-600 italic text-sm">Chưa chọn ghế</span>}
                                </div>
                            </div>
                            <div className="flex flex-col md:flex-row items-center gap-6">
                                <div className="text-center md:text-right">
                                    <p className="text-sm text-gray-400">Tổng tiền thanh toán</p>
                                    <p className="text-lg font-semibold text-[#e51932]">{totalPrice.toLocaleString()} đ</p>
                                </div>
                                <button
                                    disabled={selectedSeats.length === 0}
                                    className={`px-10 py-3 rounded-full font-bold text-sm uppercase tracking-wider transition-all cursor-pointer
                                    ${selectedSeats.length > 0
                                            ? 'bg-[#e51932] hover:bg-red-700 shadow-lg shadow-red-900/20'
                                            : 'bg-gray-800 text-gray-500 cursor-not-allowed'}
                                `}
                                    onClick={handleConfirmBooking}
                                >
                                    Tiếp tục
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
};

export default MovieBookingPage;
