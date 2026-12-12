import { useState, useEffect } from 'react';
import { X } from 'lucide-react';

const SeatLayoutDialog = ({ isOpen, onClose, seats: initialSeats, cols, onConfirm }) => {
    const [localSeats, setLocalSeats] = useState([]);
    const [isSaving, setIsSaving] = useState(false);

    // Initialize local state from props
    useEffect(() => {
        if (initialSeats) {
            setLocalSeats(initialSeats);
        }
    }, [initialSeats]);

    const handleConfirm = async () => {
        setIsSaving(true);
        try {
            await onConfirm(localSeats);
        } finally {
            setIsSaving(false);
        }
    };

    // Cycle through states: Standard -> VIP -> Broken (Inactive) -> Standard
    const cycleSeatStatus = (seatId) => {
        setLocalSeats(prevSeats =>
            prevSeats.map(seat => {
                if (seat.id !== seatId) return seat;

                if (seat.isActive && seat.seatType === 'STANDARD') {
                    return {
                        ...seat,
                        seatType: 'VIP',
                        colorCode: '#F59E0B',
                        isActive: true
                    };
                }
                if (seat.isActive && seat.seatType === 'VIP') {
                    return {
                        ...seat,
                        isActive: false
                    };
                }

                return {
                    ...seat,
                    seatType: 'STANDARD',
                    colorCode: '#CBD5E1',
                    isActive: true
                };
            })
        );
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
                onClick={onClose}
            />

            <div className="relative bg-white w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-red-500 transition-colors z-10 cursor-pointer"
                >
                    <X size={24} />
                </button>

                <div className="flex-1 overflow-y-auto px-4 md:px-12 pt-12 flex flex-col items-center">

                    {/* Screen Position */}
                    <div className="w-full max-w-xl mb-5 px-2 md:px-5">
                        <div className="h-2 bg-gray-400 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.1)]"></div>
                        <p className="text-center text-gray-400 text-[10px] mt-2 uppercase tracking-[0.3em] font-bold italic">Màn hình</p>
                    </div>

                    <p className="mb-6 text-xs text-blue-500 font-medium bg-blue-50 px-3 py-1 rounded-full text-center">
                        * Click vào ghế để đổi: Thường → VIP → Hỏng
                    </p>

                    {/* Seat Grid */}
                    {/* overflow-x + w-max mx-auto: phòng nhiều cột cuộn ngang được mà không bị cắt mất cột đầu */}
                    <div className="w-full overflow-x-auto mb-4 md:mb-12">
                    <div
                        className="grid gap-1.5 md:gap-2.5 w-max mx-auto p-1"
                        style={{
                            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`
                        }}
                    >
                        {localSeats.map((seat) => (
                            <div
                                key={seat.id}
                                onClick={() => cycleSeatStatus(seat.id)}
                                style={{
                                    backgroundColor: seat.isActive ? seat.colorCode : '#E2E8F0',
                                    borderColor: seat.isActive && seat.seatType === 'VIP' ? '#F59E0B' : 'transparent'
                                }}
                                className={`
                                    w-8 h-8 md:w-10 md:h-10 rounded-t-lg flex items-center justify-center cursor-pointer
                                    text-[10px] font-bold text-white shadow-sm border-2 select-none
                                    transition-all duration-150 active:scale-75
                                    ${seat.isActive ? 'md:hover:scale-110 shadow-md' : 'opacity-40 grayscale-[0.5]'}
                                `}
                            >
                                {seat.seatNumber}
                            </div>
                        ))}
                    </div>
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap justify-center gap-x-6 md:gap-x-10 gap-y-3 md:gap-y-4 py-4 md:py-6 border-t border-gray-100 w-full">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 bg-[#CBD5E1] rounded-t-md border border-gray-300"></div>
                            <span className="text-sm text-gray-600 font-medium">Ghế Thường</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 bg-[#F59E0B] rounded-t-md border-2 border-yellow-500"></div>
                            <span className="text-sm text-gray-600 font-medium">Ghế VIP</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 bg-[#E2E8F0] rounded-t-md border border-dashed border-gray-400 opacity-40"></div>
                            <span className="text-sm text-gray-600 font-medium">Ghế Hỏng</span>
                        </div>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="px-4 md:px-8 py-4 md:py-5 bg-gray-50 border-t flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="cursor-pointer flex items-center gap-2 px-6 py-2 text-sm font-semibold text-gray-600 bg-white border border-gray-300 rounded-xl hover:bg-gray-100"
                    >
                        Thoát
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={isSaving}
                        className={`cursor-pointer flex items-center gap-2 px-8 py-2 text-sm font-semibold text-white rounded-xl shadow-lg transition-all active:scale-95 
                        ${isSaving ? 'bg-gray-400' : 'bg-[#4394C4] hover:bg-[#367da8]'}`}
                    >
                        Lưu
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SeatLayoutDialog;