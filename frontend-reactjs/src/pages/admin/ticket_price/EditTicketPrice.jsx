import { useState, useEffect } from 'react';
import { X, Check, Banknote, Clock, User, Layers, Calendar, Armchair } from 'lucide-react';
import ticketPriceApi from '../../../services/ticketPriceApi';
import InputForm from '../../../components/admin/input/SelectInput';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import { SeatType, MovieFormat, DayType, CustomerType } from '../../../enums/ticketPriceEnums';

const EditTicketPrice = ({ isOpen, onClose, onSuccess, ticketPriceData }) => {
    const [loading, setLoading] = useState(false);
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();

    const [formData, setFormData] = useState({
        seatType: '',
        movieFormat: '',
        dayType: '',
        startRange: '',
        endRange: '',
        customerType: '',
        ticketPrice: ''
    });

    const getOptions = (enumObj) => Object.values(enumObj).map(item => item.label);
    const getValueFromLabel = (enumObj, label) => Object.values(enumObj).find(item => item.label === label)?.value;
    const getLabelFromValue = (enumObj, value) => Object.values(enumObj).find(item => item.value === value)?.label || "";

    // Fill data when editing
    useEffect(() => {
        if (isOpen && ticketPriceData) {
            const cleanMovieFormat = ticketPriceData.movieFormat?.replace(/^_+/, '') || '';

            setFormData({
                seatType: ticketPriceData.seatType || '',
                movieFormat: cleanMovieFormat,
                dayType: ticketPriceData.dayType || '',
                startRange: ticketPriceData.startRange || '',
                endRange: ticketPriceData.endRange || '',
                customerType: ticketPriceData.customerType || '',
                ticketPrice: ticketPriceData.ticketPrice || ''
            });
        }
    }, [isOpen, ticketPriceData]);

    const handleUpdate = async () => {
        const { seatType, movieFormat, dayType, startRange, endRange, customerType, ticketPrice } = formData;

        if (!seatType || !movieFormat || !dayType || !customerType || !ticketPrice || !startRange || !endRange) {
            return await notify("Lỗi nhập liệu", "Vui lòng điền đầy đủ tất cả các trường", "error");
        }
        if (startRange >= endRange) {
            return await notify("Lỗi thời gian", "Giờ bắt đầu phải nhỏ hơn giờ kết thúc", "error");
        }

        try {
            setLoading(true);

            let formattedMovieFormat = movieFormat;
            if (/^\d/.test(movieFormat)) {
                formattedMovieFormat = `_${movieFormat}`;
            }

            const payload = {
                ...formData,
                movieFormat: formattedMovieFormat,
                ticketPrice: Number(ticketPrice)
            };

            const isConfirmed = await confirm("Xác nhận cập nhật", "Bạn có chắc chắn muốn cập nhật giá vé này không?", "info");
            if (!isConfirmed) {
                setLoading(false);
                return;
            }

            await ticketPriceApi.update(ticketPriceData.id, payload);
            await notify("Thành công", "Cập nhật cấu hình giá vé thành công", "success");

            if (onSuccess) onSuccess();
        } catch (error) {
            notify("Thất bại", "Không thể cập nhật giá vé", "error");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in duration-300" onClick={onClose}></div>

            {NotificationComponent}
            {ConfirmComponent}

            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-125 overflow-hidden flex flex-col animate-in zoom-in duration-300">
                {/* Header */}
                <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-blue-50/30">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-100 text-blue-600 rounded-lg"><Banknote size={18} /></div>
                        <h3 className="text-base font-bold text-gray-800">Chỉnh sửa giá vé</h3>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors cursor-pointer text-gray-400">
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto max-h-[80vh]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-1">
                            <label className="flex items-center gap-2 text-[11px] font-bold text-gray-500 uppercase mb-1.5 ml-1"><Armchair size={12} /> Loại ghế</label>
                            <InputForm
                                isSelect={true}
                                options={getOptions(SeatType)}
                                value={formData.seatType ? [getLabelFromValue(SeatType, formData.seatType)] : []}
                                onSelect={(label) => setFormData({ ...formData, seatType: getValueFromLabel(SeatType, label) })}
                                onRemove={() => setFormData({ ...formData, seatType: '' })}
                                placeholder="Chọn ghế..."
                            />
                        </div>

                        <div className="sm:col-span-1">
                            <label className="flex items-center gap-2 text-[11px] font-bold text-gray-500 uppercase mb-1.5 ml-1"><Layers size={12} /> Định dạng</label>
                            <InputForm
                                isSelect={true}
                                options={getOptions(MovieFormat)}
                                value={formData.movieFormat ? [getLabelFromValue(MovieFormat, formData.movieFormat)] : []}
                                onSelect={(label) => setFormData({ ...formData, movieFormat: getValueFromLabel(MovieFormat, label) })}
                                onRemove={() => setFormData({ ...formData, movieFormat: '' })}
                                placeholder="Chọn định dạng..."
                                dropDownHeight='max-h-36'
                            />
                        </div>

                        <div className="sm:col-span-1">
                            <label className="flex items-center gap-2 text-[11px] font-bold text-gray-500 uppercase mb-1.5 ml-1"><Calendar size={12} /> Loại ngày</label>
                            <InputForm
                                isSelect={true}
                                options={getOptions(DayType)}
                                value={formData.dayType ? [getLabelFromValue(DayType, formData.dayType)] : []}
                                onSelect={(label) => setFormData({ ...formData, dayType: getValueFromLabel(DayType, label) })}
                                onRemove={() => setFormData({ ...formData, dayType: '' })}
                                placeholder="Chọn ngày..."
                            />
                        </div>

                        <div className="sm:col-span-1">
                            <label className="flex items-center gap-2 text-[11px] font-bold text-gray-500 uppercase mb-1.5 ml-1"><User size={12} /> Đối tượng</label>
                            <InputForm
                                isSelect={true}
                                options={getOptions(CustomerType)}
                                value={formData.customerType ? [getLabelFromValue(CustomerType, formData.customerType)] : []}
                                onSelect={(label) => setFormData({ ...formData, customerType: getValueFromLabel(CustomerType, label) })}
                                onRemove={() => setFormData({ ...formData, customerType: '' })}
                                placeholder="Chọn đối tượng..."
                            />
                        </div>

                        <div className="sm:col-span-1">
                            <label className="flex items-center gap-2 text-[11px] font-bold text-gray-500 uppercase mb-1.5 ml-1"><Clock size={12} /> Giờ bắt đầu</label>
                            <input
                                type="time"
                                className="w-full border border-gray-200 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                                value={formData.startRange}
                                onChange={(e) => setFormData({ ...formData, startRange: e.target.value })}
                            />
                        </div>

                        <div className="sm:col-span-1">
                            <label className="flex items-center gap-2 text-[11px] font-bold text-gray-500 uppercase mb-1.5 ml-1"><Clock size={12} /> Giờ kết thúc</label>
                            <input
                                type="time"
                                className="w-full border border-gray-200 rounded-lg px-3 h-10 text-sm focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                                value={formData.endRange}
                                onChange={(e) => setFormData({ ...formData, endRange: e.target.value })}
                            />
                        </div>

                        <div className="sm:col-span-2 mt-2 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                            <label className="block text-[11px] font-black text-blue-700 uppercase mb-2 tracking-wider">Giá vé cập nhật (VND)</label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-600 font-bold">₫</span>
                                <input
                                    type="number"
                                    placeholder="Nhập giá vé mới..."
                                    className="w-full bg-white border border-blue-200 rounded-lg py-2.5 pl-8 pr-4 text-base font-semibold text-gray-800 focus:ring-2 focus:ring-blue-500 outline-none shadow-sm"
                                    value={formData.ticketPrice}
                                    onChange={(e) => setFormData({ ...formData, ticketPrice: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-4 bg-gray-50 flex flex-col sm:flex-row justify-end items-center gap-3">
                    <button onClick={onClose} className="w-full sm:w-auto px-6 py-2 text-sm font-medium text-gray-500 hover:text-gray-700 cursor-pointer order-2 sm:order-1">Hủy</button>
                    <button
                        onClick={handleUpdate}
                        disabled={loading}
                        className={`w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition-all active:scale-95 cursor-pointer order-1 sm:order-2 ${loading ? 'opacity-50' : ''}`}
                    >
                        <Check size={16} /> {loading ? 'Đang lưu...' : 'Cập nhật'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default EditTicketPrice;
