import { ROOM_TYPE_CONFIG } from '../../../enums/roomType';

const ShowtimeListItem = ({
    onClick,
    movieName,
    roomName,
    startTime,
    endTime,
    format,
    basePrice
}) => {
    const formatTime = (dateTimeString) => {
        if (!dateTimeString) return "N/A";
        const date = new Date(dateTimeString);
        return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    };

    const formatDate = (dateTimeString) => {
        if (!dateTimeString) return "N/A";
        const date = new Date(dateTimeString);
        return date.toLocaleDateString('vi-VN');
    };

    const config = ROOM_TYPE_CONFIG[format] || {
        label: format,
        style: "bg-gray-50 text-gray-600 border-gray-200"
    };

    return (
        <div
            onClick={onClick}
            className="cursor-pointer w-full grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-white px-4 pt-2.5 md:pt-4 pb-1 md:pb-2 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-xs md:text-sm overflow-hidden"
        >

            <div className="col-span-6 md:col-span-4 font-medium text-blue-500 truncate hover:underline transition-all">
                {movieName}
            </div>

            <div className="hidden md:block md:col-span-3 text-gray-700 font-medium truncate">
                {roomName}
            </div>

            <div className="hidden md:flex md:col-span-3 flex-col gap-1">
                <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-orange-50 text-orange-600 border border-orange-200 rounded text-[11px] font-bold whitespace-nowrap">
                        {formatTime(startTime)} - {formatTime(endTime)}
                    </span>
                </div>
                <span className="text-[13px] font-semibold text-gray-500 ml-1">
                    {formatDate(startTime)}
                </span>
            </div>

            <div className="col-span-4 md:col-span-2 flex flex-col items-end gap-1">
                <span className={`px-2 py-0.5 border rounded text-[10px] font-bold uppercase whitespace-nowrap ${config.style}`}>
                    {config.label}
                </span>

                <span className="text-xs font-semibold text-gray-600 whitespace-nowrap">
                    {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(basePrice)}
                </span>
            </div>
        </div>
    );
};

export default ShowtimeListItem;