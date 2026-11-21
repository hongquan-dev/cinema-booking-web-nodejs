import { LayoutGrid, Pencil, Trash2 } from 'lucide-react';
import { numberToRowLetter } from '../../../utils/seatUtils';
import { ROOM_TYPE_CONFIG } from '../../../enums/roomType.js';

const RoomListItem = ({
    name,
    roomId,
    roomType,
    totalSeats,
    rowsCount,
    colsCount,
    onShowLayout,
    onEdit,
    onDelete
}) => {
    const endRowLetter = numberToRowLetter(rowsCount);

    const getBadgeStyle = (type) => {
        const baseClass = "px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap uppercase";

        const config = ROOM_TYPE_CONFIG[type?.toUpperCase()];

        if (config) {
            return `${baseClass} ${config.style}`;
        }

        return `${baseClass} bg-gray-50 text-gray-500 border-gray-200`;
    };
    return (
        <div className="w-full grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-white p-3.5 md:p-4 border-b border-gray-100 transition-all duration-300 text-sm overflow-hidden">

            <div
                className="col-span-6 md:col-span-4 font-medium text-blue-500 truncate transition-all"
                title={name}
            >
                {name}
            </div>

            <div className="hidden lg:block lg:col-span-2">
                <span className={getBadgeStyle(roomType)}>
                    {roomType || "Tiêu chuẩn"}
                </span>
            </div>

            <div className="hidden md:block md:col-span-2 text-gray-700 font-medium md:text-left">
                {totalSeats} <span className="md:hidden lg:inline text-gray-400 font-normal text-xs">seats</span>
            </div>

            <div className="hidden xl:block xl:col-span-2 text-gray-600 font-medium">
                {rowsCount} <span className="text-gray-400 font-normal text-[12px]">(A-{endRowLetter})</span>
            </div>

            <div className="hidden 2xl:block 2xl:col-span-1 text-gray-600 font-medium">
                {colsCount} <span className="text-gray-400 font-normal text-[12px]">(1-{colsCount})</span>
            </div>

            <div className="col-span-4 md:col-span-1 flex justify-end gap-1.5">
                <button
                    onClick={onShowLayout}
                    className="p-1.5 rounded bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors cursor-pointer border border-amber-100"
                    title="Seat Layout"
                >
                    <LayoutGrid size={15} />
                </button>

                <button
                    onClick={onEdit}
                    className="p-1.5 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-100"
                    title="Edit"
                >
                    <Pencil size={15} />
                </button>

                <button
                    onClick={() => onDelete(roomId)}
                    className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100 transition-colors cursor-pointer border border-red-100"
                    title="Delete"
                >
                    <Trash2 size={15} />
                </button>
            </div>
        </div>
    );
};

export default RoomListItem;