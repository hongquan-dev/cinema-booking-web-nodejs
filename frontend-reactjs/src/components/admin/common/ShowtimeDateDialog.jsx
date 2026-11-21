import { useState, useEffect } from 'react';
import { X, Calendar } from 'lucide-react';
import CustomButton from './CustomButton';

const ShowtimeDateDialog = ({ isOpen, onClose, onSave, initialDate = '', title = 'Thêm ngày chiếu' }) => {
    const [date, setDate] = useState(initialDate);

    useEffect(() => {
        if (isOpen) {
            setDate(initialDate || new Date().toISOString().split('T')[0]);
        }
    }, [isOpen, initialDate]);

    if (!isOpen) return null;

    const handleConfirm = () => {
        if (date) {
            onSave(date);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

            {/* Modal Content */}
            <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer">
                        <X size={22} />
                    </button>
                </div>

                <div className="p-5">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Chọn ngày chiếu phim
                    </label>
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                            <Calendar size={18} />
                        </div>
                        <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="block w-full pl-10 pr-3 py-2.5 border border-gray-300 rounded-lg text-gray-900 sm:text-md transition-all"
                        />
                    </div>
                    <p className="mt-2 text-xs text-gray-500 italic">
                        * Định dạng: Năm - Tháng - Ngày
                    </p>
                </div>

                <div className="px-5 py-4 bg-gray-50 flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                    >
                        Hủy
                    </button>
                    <CustomButton
                        title="Xác nhận lưu"
                        bgColor="bg-[#4394C4]"
                        hoverColor="hover:bg-[#367da8]"
                        textColor="white"
                        onClick={handleConfirm}
                    />
                </div>
            </div>
        </div>
    );
};

export default ShowtimeDateDialog;