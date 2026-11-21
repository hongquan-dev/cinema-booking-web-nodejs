import { Clock, Pencil, Trash2 } from 'lucide-react';
import { ROOM_TYPE_CONFIG } from '../../../enums/roomType';
import { DAY_TYPE_CONFIG, CUSTOMER_TYPE_CONFIG } from '../../../enums/ticketPriceEnums';

const TicketPriceListItem = ({
    seatType,
    movieFormat,
    dayType,
    timeRange,
    customerType,
    price,
    onEdit,
    onDelete
}) => {
    const formatVND = (amount) => {
        return new Intl.NumberFormat('vi-VN', {
            style: 'currency',
            currency: 'VND'
        }).format(amount);
    };

    const getFormatDisplay = (format) => {
        const cleanKey = format?.startsWith('_') ? format.substring(1) : format;
        const config = ROOM_TYPE_CONFIG[cleanKey];
        return {
            label: config ? config.label : cleanKey,
            style: config ? config.style : "bg-gray-50 text-gray-600 border-gray-100"
        };
    };

    const formatInfo = getFormatDisplay(movieFormat);

    const seatTypeStyles = {
        STANDARD: "text-slate-700",
        VIP: "text-amber-600",
        SWEETBOX: "text-rose-500"
    };

    return (
        <div className="w-full grid grid-cols-12 gap-2 md:gap-4 items-center bg-white p-3 md:p-4 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-sm overflow-hidden">

            <div className="col-span-6 sm:col-span-4 md:col-span-3 flex flex-col sm:flex-row sm:items-center gap-1 md:gap-2">
                <span className={`font-bold uppercase text-[11px] md:text-[12px] tracking-wider shrink-0 ${seatTypeStyles[seatType] || "text-gray-600"}`}>
                    {seatType}
                </span>
                <span className={`px-2 py-0.5 rounded border text-[10px] md:text-[10px] font-semibold whitespace-nowrap w-fit ${formatInfo.style}`}>
                    {formatInfo.label}
                </span>
            </div>

            <div className="hidden md:flex md:col-span-2">
                <span className={`px-2 py-1 rounded border text-[11px] font-semibold whitespace-nowrap ${DAY_TYPE_CONFIG[dayType]?.style || ""}`}>
                    {DAY_TYPE_CONFIG[dayType]?.label || dayType}
                </span>
            </div>

            <div className="hidden md:flex md:col-span-3 items-center gap-2 text-gray-600">
                <Clock size={14} className="text-gray-400 shrink-0" />
                <span className="text-[11px] md:text-[12px] font-medium tracking-tight">{timeRange}</span>
            </div>

            <div className="hidden lg:flex lg:col-span-2">
                <span className={`px-2 py-1 rounded border text-[10px] font-semibold uppercase tracking-tight ${CUSTOMER_TYPE_CONFIG[customerType]?.style || ""}`}>
                    {CUSTOMER_TYPE_CONFIG[customerType]?.label || customerType}
                </span>
            </div>

            <div className="col-span-3 sm:col-span-2 md:col-span-2 lg:col-span-1 text-right">
                <span className="font-semibold text-red-500 text-[12px] sm:text-xs md:text-sm lg:text-base whitespace-nowrap">
                    {formatVND(price)}
                </span>
            </div>

            <div className="col-span-3 sm:col-span-2 md:col-span-2 lg:col-span-1 flex justify-end gap-1 md:gap-1.5">
                <button
                    onClick={(e) => { e.stopPropagation(); onEdit(); }}
                    className="p-1.5 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-100"
                    title="Edit"
                >
                    <Pencil size={14} className="md:w-3.75 md:h-3.75" />
                </button>

                <button
                    onClick={(e) => { e.stopPropagation(); onDelete(); }}
                    className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100 transition-colors cursor-pointer border border-red-100"
                    title="Delete"
                >
                    <Trash2 size={14} className="md:w-3.75 md:h-3.75" />
                </button>
            </div>
        </div>
    );
};

export default TicketPriceListItem;