// Sơ đồ ghế + chú thích, dùng chung cho ShowtimeBookingPage và MovieBookingPage.
// Trên điện thoại ghế nhỏ hơn; phòng nhiều cột thì cuộn ngang (khung w-max mx-auto giữ sơ đồ ở giữa
// mà vẫn cuộn được tới ghế đầu hàng, khác với items-center sẽ cắt mất phần bên trái).
const SeatMap = ({ groupedSeats, selectedSeats, onSeatClick }) => {
    const isWide = groupedSeats.some(row => row.length > 10);

    return (
        <>
            <div className="w-full overflow-x-auto no-scrollbar mb-3 md:mb-10 px-3">
                <div className="w-max mx-auto flex flex-col gap-1.5 sm:gap-2 md:gap-3 p-1">
                    {groupedSeats.map((row, rIdx) => (
                        <div key={rIdx} className="flex gap-1 sm:gap-1.5 md:gap-2">
                            {row.map((seat) => {
                                const isSelected = selectedSeats.some(s => s.id === seat.id);
                                const staticColor = seat.seatType === "VIP" ? "#f97316" : "#2d343c";

                                return (
                                    <button
                                        key={seat.id}
                                        disabled={seat.reserved}
                                        onClick={() => onSeatClick(seat)}
                                        style={{
                                            backgroundColor: seat.reserved ? '#1a1d23' : (isSelected ? '#3b82f6' : staticColor),
                                        }}
                                        className={`
                                            w-7 h-7 sm:w-8 sm:h-8 md:w-10 md:h-10 rounded-md flex items-center justify-center shrink-0
                                            text-[9px] sm:text-[10px] md:text-xs font-bold transition-all duration-200
                                            ${seat.reserved ? 'cursor-not-allowed opacity-20 grayscale' : 'md:hover:scale-110 active:scale-95 cursor-pointer'}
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
            </div>

            {isWide && (
                <p className="md:hidden text-center text-[11px] text-gray-500 italic mb-4">Vuốt ngang để xem hết sơ đồ ghế</p>
            )}

            {/* Legend */}
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 md:gap-6 text-[12px] text-gray-400 mb-6 md:mb-10 border-t border-gray-800 pt-4 w-full px-4">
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
        </>
    );
};

export default SeatMap;
