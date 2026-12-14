import { useState, useEffect } from 'react';
import HeaderClient from '../../components/user/navigation/HeaderClient';
import ShowtimePreviewCard from '../../components/user/card/ShowtimePreviewCard';
import Footer from '../../components/user/navigation/Footer';
import showtimeApi from '../../services/showtimeApi';
import cinemaApi from '../../services/cinemaApi';
import movieShowDateApi from '../../services/movieShowDateApi';
import { configuredShowDates } from '../../utils/showDates';

const ShowtimePage = () => {
    const [dates, setDates] = useState([]);
    const [datesLoaded, setDatesLoaded] = useState(false);
    const [selectedDate, setSelectedDate] = useState('');

    // Every show date configured by the admin, the first one selected
    useEffect(() => {
        const fetchShowDates = async () => {
            try {
                const res = await movieShowDateApi.getAll();
                const showDates = configuredShowDates(res.data);
                setDates(showDates.map((date, index) => ({ ...date, active: index === 0 })));
                setSelectedDate(showDates[0]?.fullDate || '');
            } catch (error) {
                console.error("Error fetching show dates:", error);
            } finally {
                setDatesLoaded(true);
            }
        };

        fetchShowDates();
    }, []);

    const [moviesWithShowtimes, setMoviesWithShowtimes] = useState([]);
    const [loading, setLoading] = useState(false);

    const [cinemaId, setCinemaId] = useState("");

    // Call API to get showtimes by cinema and date
    useEffect(() => {
        const fetchShowtimes = async () => {
            let currentCinemaId = cinemaId;

            if (!currentCinemaId) {
                try {
                    const cinemaRes = await cinemaApi.getOldestId();
                    if (cinemaRes.data) {
                        currentCinemaId = cinemaRes.data.data || cinemaRes.data;
                        setCinemaId(currentCinemaId);
                    }
                } catch (error) {
                    console.error("Error fetching cinema id:", error);
                }
            }

            if (!currentCinemaId || !selectedDate) return;

            setLoading(true);
            try {
                // Get showtimes by cinema and date
                const res = await showtimeApi.getGrouped(currentCinemaId, selectedDate);
                setMoviesWithShowtimes(res.data || []);
            } catch (error) {
                console.error("Error fetching showtimes:", error);
                setMoviesWithShowtimes([]);
            } finally {
                setLoading(false);
            }
        };

        fetchShowtimes();
    }, [selectedDate, cinemaId]);

    const handleDateClick = (fullDate) => {
        setSelectedDate(fullDate);

        const updatedDates = dates.map(date => ({
            ...date,
            active: date.fullDate === fullDate
        }));

        setDates(updatedDates);
    };

    return (
        <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
            <HeaderClient />

            <main className="max-w-7xl mx-auto mt-4 md:mt-6 px-6 pb-6 flex-grow">
                {/* Section Header */}
                <div className="flex flex-col items-center mb-6">
                    <div className="flex items-center gap-2 mb-4">
                        <div className="w-4 h-4 bg-red-500 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.5)]"></div>
                        <h2 className="text-xl font-bold text-white tracking-tight">Phim đang chiếu</h2>
                    </div>

                    {/* Date Selector */}
                    <div className="flex flex-wrap justify-center gap-4">
                        {dates.map((date) => {
                            const isActive = selectedDate === date.fullDate;
                            return (
                                <button
                                    key={date.id}
                                    onClick={() => handleDateClick(date.fullDate)}
                                    className={`cursor-pointer px-3 py-2 rounded-lg font-semibold text-sm transition-all transform active:scale-95 ${isActive
                                        ? "bg-gradient-to-r from-red-700 to-red-500 text-white shadow-lg shadow-red-900/40 border border-red-400"
                                        : "bg-transparent border border-gray-800 text-gray-400 hover:bg-gray-800 hover:text-white"
                                        }`}
                                >
                                    {date.display}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Grid Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-1">
                    {moviesWithShowtimes.map((item) => (
                        <ShowtimePreviewCard
                            key={`${item.movie.id}-${item.roomType}`}
                            movie={item.movie}
                            showtimes={item.showtimes}
                            roomType={item.roomType}
                            dateList={dates}
                        />
                    ))}
                </div>

                {datesLoaded && moviesWithShowtimes.length === 0 && (
                    <div className="py-5 md:py-10 text-center">
                        <p className="text-gray-500 italic text-md md:text-lg">
                            {selectedDate ? `Chưa có suất chiếu cho ngày ${selectedDate.split("-").reverse().join("/")}` : 'Chưa có ngày chiếu nào'}
                        </p>
                    </div>
                )}
            </main>

            <Footer />
        </div>
    );
};

export default ShowtimePage;
