const OrderListItem = ({
    orderId,
    movieName,
    showtime,
    roomName,
    status,
    checkedInAt,
    onCheckin,
    totalPrice,
    bookingDate,
    onClick
}) => {
    const getStatusStyle = (status) => {
        switch (status) {
            case "Đã đặt": return "bg-green-50 text-green-600 border-green-200";
            case "Chờ xử lý": return "bg-yellow-50 text-yellow-600 border-yellow-200";
            case "Đã hủy": return "bg-red-50 text-red-600 border-red-200";
            default: return "bg-gray-50 text-gray-600 border-gray-200";
        }
    };

    return (
        <div onClick={onClick} className="cursor-pointer w-full grid grid-cols-10 md:grid-cols-13 gap-2 md:gap-4 items-center bg-white p-3 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-xs md:text-sm overflow-hidden">

            <div className="hidden sm:block sm:col-span-2 font-medium text-gray-600">
                #{orderId}
            </div>

            <div className="col-span-4 md:col-span-3 font-medium text-blue-500 truncate hover:underline">
                {movieName}
            </div>

            <div className="col-span-3 md:col-span-2 ml-5 md:ml-0 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-orange-50 text-orange-600 border border-orange-200 rounded text-[11px] font-bold whitespace-nowrap">
                        {showtime.start} - {showtime.end}
                    </span>
                </div>
                <span className="md:text-[13px] text-[11px] font-semibold text-gray-500 ml-1">
                    {showtime.date}
                </span>
            </div>

            <div className="hidden lg:block lg:col-span-1 text-center font-medium">
                {roomName}
            </div>

            <div className="hidden md:flex md:col-span-2 flex-col items-center gap-1">
                <span className={`px-2 py-1 border rounded text-[10px] md:text-xs font-medium whitespace-nowrap ${getStatusStyle(status)}`}>
                    {status}
                </span>
                {checkedInAt && (
                    <span className="px-2 py-0.5 border rounded text-[10px] md:text-xs font-medium whitespace-nowrap bg-blue-50 text-blue-600 border-blue-200">
                        Đã check-in
                    </span>
                )}
                {onCheckin && (
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onCheckin(); }}
                        className="px-2 py-0.5 rounded text-[10px] md:text-xs font-semibold whitespace-nowrap text-white bg-[#4dc3f7] hover:bg-[#3db0e3] cursor-pointer"
                    >
                        Check-in
                    </button>
                )}
            </div>

            <div className="col-span-3 md:col-span-1 text-right font-semibold text-orange-600">
                {totalPrice.toLocaleString()}đ
            </div>

            <div className="hidden xl:block xl:col-span-2 text-right text-gray-500 font-medium whitespace-nowrap">
                {bookingDate}
            </div>
        </div>
    );
};

export default OrderListItem;