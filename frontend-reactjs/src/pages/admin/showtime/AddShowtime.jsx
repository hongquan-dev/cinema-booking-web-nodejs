import { useState, useEffect, useCallback } from 'react';
import { X, ArrowRight, MapPin, Ticket, Check, Clock } from 'lucide-react';
import cinemaApi from '../../../services/cinemaApi';
import movieApi from '../../../services/movieApi';
import roomApi from '../../../services/roomApi';
import showtimeApi from '../../../services/showtimeApi';
import InputForm from '../../../components/admin/input/SelectInput';
import useNotification from '../../../hooks/useNotification';

const AddShowtime = ({ isOpen, onClose }) => {
    // --- UI State ---
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const { notify, NotificationComponent } = useNotification();

    // --- Data Lists ---
    const [cinemas, setCinemas] = useState([]);
    const [movies, setMovies] = useState([]);
    const [rooms, setRooms] = useState([]);

    // --- Search Queries ---
    const [movieQuery, setMovieQuery] = useState("");
    const [roomQuery, setRoomQuery] = useState("");

    // --- Form State ---
    const [selectedCinema, setSelectedCinema] = useState(null);
    const [formData, setFormData] = useState({
        movie: null,
        room: null,
        showDate: '',
        startTime: '',
        endTime: '',
        price: ''
    });

    // Reset form when modal opens/closes
    useEffect(() => {
        if (isOpen) {
            fetchCinemas();
            fetchMovies();
            setStep(1);
            setSelectedCinema(null);
            setFormData({
                movie: null, room: null, showDate: '',
                startTime: '', endTime: '', price: ''
            });
        }
    }, [isOpen]);

    // --- API Calls ---
    const fetchCinemas = async () => {
        try {
            const response = await cinemaApi.getAll(1, 50, "");
            setCinemas(response.cinemas || []);
        } catch (error) {
            console.error("Failed to fetch cinemas:", error);
        }
    };

    const fetchMovies = useCallback(async (q = "") => {
        try {
            const res = await movieApi.getAll(1, 100, q);
            setMovies(res.movies || []);
        } catch (err) { console.error("Movie search error:", err); }
    }, []);

    const fetchRooms = useCallback(async (q = "") => {
        if (!selectedCinema) return;
        try {
            const res = await roomApi.getByCinema(selectedCinema.id, 1, 50, q);
            setRooms(res.rooms || []);
        } catch (err) { console.error("Room search error:", err); }
    }, [selectedCinema]);

    // Load rooms when moving to step 2
    useEffect(() => {
        if (step === 2 && selectedCinema) {
            fetchRooms("");
        }
    }, [step, selectedCinema, fetchRooms]);

    // --- Logic: Auto Calculate End Time and Price ---
    useEffect(() => {
        if (formData.movie && formData.startTime) {
            const [hours, minutes] = formData.startTime.split(':').map(Number);
            const duration = parseInt(formData.movie.duration) || 0;
            const buffer = 15; // 20 mins cleaning/ads buffer

            const totalMinutes = hours * 60 + minutes + duration + buffer;
            const endHours = Math.floor(totalMinutes / 60) % 24;
            const endMins = totalMinutes % 60;

            const calculatedEnd = `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`;
            setFormData(prev => ({ ...prev, endTime: calculatedEnd }));
        }
    }, [formData.movie, formData.startTime]);

    // --- Handle Submit ---
    const handleSaveShowtime = async () => {
        const { movie, room, showDate, startTime, price } = formData;
        if (!movie || !room || !showDate || !startTime || !price) {
            return await notify("Lỗi nhập liệu", "Vui lòng điền đầy đủ thông tin", "error");
        }

        const roomType = room.roomType?.toUpperCase();
        const movieFormats = movie.selectedFormats?.map(f => f.toUpperCase()) || [];
        const isMatch = movieFormats.some(f => roomType.includes(f) || f.includes(roomType));

        if (!isMatch) {
            return await notify("Lỗi định dạng", `Phòng ${room.name} (${roomType}) không hỗ trợ định dạng của phim này`, "error");
        }

        try {
            setLoading(true);
            const combinedStartTime = `${showDate}T${startTime}:00`;

            const payload = {
                cinemaId: selectedCinema.id,
                movieId: movie.id,
                roomId: room.id,
                startTime: combinedStartTime,
                basePrice: Number(price)
            };

            await showtimeApi.create(payload);
            await notify("Thành công", "Đã tạo suất chiếu mới", "success");
            onClose();
        } catch (error) {
            notify("Thất bại", "Không thể tạo suất chiếu", "error");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-in fade-in duration-300" onClick={onClose}></div>
            {NotificationComponent}

            <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in zoom-in duration-300">
                {/* Header */}
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-white">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-sky-50 text-sky-600 rounded-lg"><Ticket size={20} /></div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-800">Tạo suất chiếu mới</h3>
                            <p className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold">
                                {step === 1 ? 'Bước 1: Chọn rạp chiếu' : `Bước 2: Chi tiết tại ${selectedCinema?.name}`}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors cursor-pointer text-gray-400"><X size={20} /></button>
                </div>

                {/* Body */}
                <div className="p-6 min-h-75">
                    {step === 1 ? (
                        <div className="space-y-5 animate-in slide-in-from-left duration-300">
                            <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-100 rounded-lg text-amber-700">
                                <MapPin size={18} className="shrink-0 mt-0.5" />
                                <p className="text-xs leading-relaxed">Vui lòng chọn rạp chiếu bạn muốn thiết lập. Hệ thống sẽ lọc danh sách phòng chiếu phù hợp.</p>
                            </div>
                            <InputForm
                                title="Chọn rạp chiếu"
                                placeholder={"Hãy chọn một rạp chiếu"}
                                isSelect={true}
                                options={cinemas.map(c => c.name)}
                                value={selectedCinema ? [selectedCinema.name] : []}
                                onSelect={(name) => setSelectedCinema(cinemas.find(c => c.name === name))}
                                onRemove={() => setSelectedCinema(null)}
                                dropDownHeight='max-h-36'
                            />
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-x-5 gap-y-4 animate-in slide-in-from-right duration-300">
                            {/* Movie Select */}
                            <div className="col-span-2">
                                <InputForm
                                    title="Phim chiếu"
                                    placeholder="Chọn phim..."
                                    required={!formData.movie}
                                    isSelect={true}
                                    showSearch={true}
                                    searchValue={movieQuery}
                                    onSearchChange={(val, isSubmit) => {
                                        setMovieQuery(val);
                                        if (isSubmit) fetchMovies(val);
                                    }}
                                    options={movies.map(m => `${m.movieName} [${m.selectedFormats?.join(', ') || 'N/A'}]`)}
                                    value={formData.movie ? [`${formData.movie.movieName} [${formData.movie.selectedFormats?.join(', ') || 'N/A'}]`] : []}
                                    onSelect={(val) => {
                                        const name = val.split(' [')[0];
                                        setFormData({ ...formData, movie: movies.find(m => m.movieName === name) });
                                    }}
                                    onRemove={() => setFormData({ ...formData, movie: null })}
                                    dropDownHeight='max-h-36'
                                />
                            </div>

                            {/* Room Select */}
                            <div className="col-span-2">
                                <InputForm
                                    title="Phòng chiếu"
                                    placeholder="Chọn phòng..."
                                    required={!formData.room}
                                    isSelect={true}
                                    showSearch={true}
                                    searchValue={roomQuery}
                                    onSearchChange={(val, isSubmit) => {
                                        setRoomQuery(val);
                                        if (isSubmit) fetchRooms(val);
                                    }}
                                    options={rooms.map(r => `${r.name} (${r.roomType.toUpperCase()})`)}
                                    value={formData.room ? [`${formData.room.name} (${formData.room.roomType.toUpperCase()})`] : []}
                                    onSelect={(val) => {
                                        const name = val.split(' (')[0];
                                        setFormData({ ...formData, room: rooms.find(r => r.name === name) });
                                    }}
                                    onRemove={() => setFormData({ ...formData, room: null })}
                                    dropDownHeight='max-h-36'
                                />
                            </div>

                            {/* Time & Date Inputs */}
                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Giờ bắt đầu</label>
                                <input
                                    type="time"
                                    className="w-full border border-gray-200 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-sky-500 outline-none h-10.5"
                                    value={formData.startTime}
                                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                                />
                            </div>

                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-400 uppercase mb-2 italic">Kết thúc (Dự kiến)</label>
                                <div className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm text-gray-500 flex items-center gap-2 h-10.5">
                                    <Clock size={14} />
                                    <span>{formData.endTime || '--:--'}</span>
                                </div>
                            </div>

                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Ngày chiếu</label>
                                <input
                                    type="date"
                                    min={new Date().toISOString().split('T')[0]}
                                    className="w-full border border-gray-200 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-sky-500 outline-none h-10.5"
                                    value={formData.showDate}
                                    onChange={(e) => setFormData({ ...formData, showDate: e.target.value })}
                                />
                            </div>

                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Giá vé cơ sở</label>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-semibold">₫</span>
                                    <input
                                        type="number"
                                        placeholder="VD: 85000"
                                        className="w-full border border-gray-200 rounded-lg p-2.5 pl-8 text-sm focus:ring-2 focus:ring-sky-500 outline-none h-10.5"
                                        value={formData.price}
                                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-gray-50 flex justify-end items-center gap-3">
                    {step === 2 && (
                        <button
                            onClick={() => setStep(1)}
                            className="mr-auto text-sm font-medium text-sky-600 hover:underline cursor-pointer"
                        >
                            Quay lại
                        </button>
                    )}

                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-gray-700 cursor-pointer">Hủy</button>

                    {step === 1 ? (
                        <button
                            onClick={() => setStep(2)}
                            disabled={!selectedCinema}
                            className={`flex items-center gap-2 pl-6 pr-4 py-2 rounded-lg text-sm font-bold transition-all duration-300
                                ${selectedCinema ? 'bg-sky-500 text-white hover:bg-sky-600 shadow-md cursor-pointer' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}
                        >
                            Kế tiếp <ArrowRight size={16} />
                        </button>
                    ) : (
                        <button
                            onClick={handleSaveShowtime}
                            disabled={loading}
                            className={`flex items-center gap-2 pl-6 pr-6 py-2 bg-emerald-500 text-white rounded-lg text-sm font-bold hover:bg-emerald-600 shadow-md transition-all cursor-pointer ${loading ? 'opacity-50' : ''}`}
                        >
                            {loading ? 'Đang lưu...' : <><Check size={16} /> Lưu suất chiếu</>}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AddShowtime;
