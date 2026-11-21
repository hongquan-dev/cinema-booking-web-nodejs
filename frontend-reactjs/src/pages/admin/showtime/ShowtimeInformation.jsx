import { useState, useEffect, useCallback } from 'react';
import { X, Save, Trash2, Ticket, Clock, RotateCw, MapPin } from 'lucide-react';
import movieApi from '../../../services/movieApi';
import roomApi from '../../../services/roomApi';
import showtimeApi from '../../../services/showtimeApi';
import InputForm from '../../../components/admin/input/SelectInput';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';

const ShowtimeInformation = ({ id, isOpen, onClose }) => {
    // --- UI State ---
    const [loading, setLoading] = useState(false);
    const [isError, setError] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();

    // --- Data Lists ---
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

    // --- Effect: Load Initial Data ---
    useEffect(() => {
        if (isOpen && id) {
            const loadInitialData = async () => {
                setLoading(true);
                try {
                    const [movieRes, showtimeDetail] = await Promise.all([
                        movieApi.getAll(1, 100, ""),
                        showtimeApi.getById(id)
                    ]);

                    setMovies(movieRes.movies || []);

                    const data = showtimeDetail.data;
                    const startTimeDate = new Date(data.startTime);

                    setSelectedCinema(data.room?.cinema);

                    setFormData({
                        movie: data.movie,
                        room: data.room,
                        showDate: startTimeDate.toISOString().split('T')[0],
                        startTime: startTimeDate.toTimeString().split(' ')[0].substring(0, 5),
                        price: data.basePrice
                    });

                    if (data.room?.cinema?.id) {
                        const roomRes = await roomApi.getByCinema(data.room.cinema.id, 1, 50, "");
                        setRooms(roomRes.rooms || []);
                    }
                    setError(false);
                } catch (error) {
                    notify("Lỗi", "Không thể tải thông tin suất chiếu", "error");
                    setError(true);
                } finally { setLoading(false); }
            };
            loadInitialData();
        }
    }, [isOpen, id]);

    useEffect(() => {
        if (formData.movie && formData.startTime) {
            const [hours, minutes] = formData.startTime.split(':').map(Number);
            const duration = parseInt(formData.movie.duration) || 0;
            const buffer = 15;
            const totalMinutes = hours * 60 + minutes + duration + buffer;
            const endHours = Math.floor(totalMinutes / 60) % 24;
            const endMins = totalMinutes % 60;
            setFormData(prev => ({
                ...prev,
                endTime: `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`
            }));
        }
    }, [formData.movie, formData.startTime]);

    const fetchRooms = useCallback(async (q = "") => {
        if (!selectedCinema?.id) return;
        try {
            const res = await roomApi.getByCinema(selectedCinema.id, 1, 50, q);
            setRooms(res.rooms || []);
        } catch (err) { console.error(err); }
    }, [selectedCinema]);

    const fetchMovies = useCallback(async (q = "") => {
        try {
            const res = await movieApi.getAll(1, 100, q);
            setMovies(res.movies || []);
        } catch (err) { console.error(err); }
    }, []);

    const handleUpdate = async () => {
        const { movie, room, showDate, startTime, price } = formData;
        if (!movie || !room || !showDate || !startTime || !price) {
            return notify("Lỗi", "Vui lòng nhập đủ thông tin", "error");
        }

        // Validate format compatibility (Movie Formats vs Room Type)
        const roomType = room.roomType?.toUpperCase();
        const movieFormats = movie.selectedFormats?.map(f => f.toUpperCase()) || [];
        const isMatch = movieFormats.some(f => roomType.includes(f) || f.includes(roomType));

        if (!isMatch) {
            return notify("Lỗi định dạng", `Phòng ${room.name} (${roomType}) không hỗ trợ định dạng của phim này`, "error");
        }

        setSubmitting(true);
        try {
            const payload = {
                movieId: movie.id,
                roomId: room.id,
                startTime: `${showDate}T${startTime}:00`,
                basePrice: Number(price)
            };

            const isConfirmed = await confirm("Xác nhận cập nhật", "Bạn có chắc chắn muốn cập nhật suất chiếu này không?", "info");
            if (!isConfirmed) {
                return;
            }
            await showtimeApi.update(id, payload);
            await notify("Thành công", "Đã cập nhật suất chiếu", "success");
            // onClose(true);
        } catch (error) {
            notify("Thất bại", "Không thể cập nhật suất chiếu", "error");
        } finally { setSubmitting(false); }
    };

    const handleDelete = async () => {
        const isConfirmed = await confirm("Xác nhận xóa", "Bạn có chắc chắn muốn xóa suất chiếu này không?", "danger");
        if (!isConfirmed) {
            return;
        }

        setSubmitting(true);
        try {
            await showtimeApi.delete(id);
            await notify("Thành công", "Đã xóa suất chiếu", "success");
            onClose(true);
        } catch (error) {
            notify("Thất bại", "Không thể xóa suất chiếu", "error");
        } finally { setSubmitting(false); }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/45 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => onClose(false)} />
            {NotificationComponent}
            {ConfirmComponent}

            <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in duration-300">

                {/* Header: Cinema name is fixed as a sub-title label */}
                <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-white">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg"><Ticket size={20} /></div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-800">Chi tiết suất chiếu</h3>
                            <div className="flex items-center gap-1.5 text-indigo-500 font-semibold uppercase text-[10px] tracking-wider mt-0.5">
                                <MapPin size={10} />
                                <span>{selectedCinema?.name || 'Đang tải...'}</span>
                            </div>
                        </div>
                    </div>
                    <button onClick={() => onClose(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400 cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 min-h-75">
                    {loading ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 space-y-2">
                            <RotateCw className="animate-spin text-indigo-500" />
                            <span className="text-sm font-medium">Đang tải dữ liệu...</span>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                            {/* Movie Select with Format tags */}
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
                                    options={rooms.map(r => `${r.name} (${r.roomType?.toUpperCase()})`)}
                                    value={formData.room ? [`${formData.room.name} (${formData.room.roomType?.toUpperCase()})`] : []}
                                    onSelect={(val) => {
                                        const name = val.split(' (')[0];
                                        setFormData({ ...formData, room: rooms.find(r => r.name === name) });
                                    }}
                                    onRemove={() => setFormData({ ...formData, room: null })}
                                    dropDownHeight='max-h-36'
                                />
                            </div>

                            {/* Time & Date */}
                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Giờ bắt đầu</label>
                                <input
                                    type="time"
                                    required
                                    className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 h-10.5 transition-all"
                                    value={formData.startTime}
                                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                                />
                            </div>

                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-400 uppercase mb-2 italic">Kết thúc (Dự kiến)</label>
                                <div className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm text-gray-500 flex items-center gap-2 h-10.5">
                                    <Clock size={14} /> <span>{formData.endTime || '--:--'}</span>
                                </div>
                            </div>

                            <div className="col-span-1">
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Ngày chiếu</label>
                                <input
                                    type="date"
                                    required
                                    className="w-full border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 h-10.5 transition-all"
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
                                        required
                                        placeholder="VD: 75000"
                                        className="w-full border border-gray-200 rounded-lg p-2.5 pl-8 text-sm outline-none focus:ring-2 focus:ring-indigo-500 h-10.5 transition-all"
                                        value={formData.price}
                                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-3">
                    <button
                        onClick={handleDelete}
                        disabled={submitting || loading || isError}
                        className="flex items-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm font-bold transition-all border border-red-100 shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                        <Trash2 size={16} /> Xóa
                    </button>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => onClose(false)}
                            className="px-4 py-2 text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors cursor-pointer"
                        >
                            Hủy
                        </button>
                        <button
                            onClick={handleUpdate}
                            disabled={submitting || loading || isError}
                            className="flex items-center gap-2 px-6 py-2 bg-indigo-600 text-white rounded-lg text-sm font-bold hover:bg-indigo-700 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                        >
                            <Save size={16} /> Cập nhật
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ShowtimeInformation;
