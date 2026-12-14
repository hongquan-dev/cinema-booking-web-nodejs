// Thanh "ghế đã chọn / tổng tiền / Tiếp tục" dưới sơ đồ ghế.
// Điện thoại: dính đáy màn hình (sticky) để luôn bấm được "Tiếp tục" khi đang chọn ghế.
// Từ md trở lên: thẻ bình thường như bản desktop.
const BookingSummaryBar = ({ selectedSeats, totalPrice, onContinue }) => {
    const hasSeats = selectedSeats.length > 0;
    const canContinue = hasSeats && totalPrice > 0; // 0 = bảng giá chưa tải xong

    return (
        <div className="w-full sticky bottom-0 z-30 md:static md:px-10 md:mb-11">
            <div className="w-full bg-[#10141b]/95 backdrop-blur-md md:backdrop-blur-none md:bg-[#10141b] border-t md:border border-gray-800 md:rounded-xl px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:p-4 flex items-center justify-between gap-3 md:gap-6 shadow-[0_-10px_30px_rgba(0,0,0,0.5)] md:shadow-none">
                <div className="min-w-0 flex-1">
                    <p className="text-xs md:text-sm text-gray-400 mb-1">Ghế đã chọn:</p>
                    <div className="flex flex-wrap gap-1.5 md:gap-2 max-h-13 md:max-h-none overflow-y-auto no-scrollbar">
                        {hasSeats ? selectedSeats.map(s => (
                            <span key={s.id} className="text-white font-bold bg-gray-800 px-2 py-0.5 md:py-1 rounded text-xs">
                                {s.seatNumber}
                            </span>
                        )) : <span className="text-gray-600 italic text-sm">Chưa chọn ghế</span>}
                    </div>
                </div>
                <div className="flex items-center gap-3 md:gap-6 shrink-0">
                    <div className="text-right">
                        <p className="text-xs md:text-sm text-gray-400">
                            <span className="md:hidden">Tổng tiền</span>
                            <span className="hidden md:inline">Tổng tiền thanh toán</span>
                        </p>
                        <p className="text-base md:text-lg font-semibold text-[#e51932] whitespace-nowrap">{totalPrice.toLocaleString()} đ</p>
                    </div>
                    <button
                        disabled={!canContinue}
                        className={`px-5 md:px-10 py-2.5 md:py-3 rounded-full font-bold text-sm uppercase tracking-wider transition-all whitespace-nowrap
                        ${canContinue
                                ? 'bg-[#e51932] hover:bg-red-700 shadow-lg shadow-red-900/20 cursor-pointer'
                                : 'bg-gray-800 text-gray-500 cursor-not-allowed'}
                    `}
                        onClick={onContinue}
                    >
                        Tiếp tục
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BookingSummaryBar;
