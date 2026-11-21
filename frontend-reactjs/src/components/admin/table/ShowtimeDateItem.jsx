import { Pencil, Trash2, Calendar } from 'lucide-react';

const ShowtimeDateItem = ({ item, onEdit, onDelete }) => {
    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const days = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
        const dayName = days[date.getDay()];
        const datePart = date.toLocaleDateString('vi-VN');
        return `${dayName} - ${datePart}`;
    };

    return (
        <div className="w-full grid grid-cols-12 gap-4 items-center bg-white p-4 border-b border-gray-100 transition-all duration-200 text-sm">

            <div className="col-span-3 font-mono text-sm truncate font-medium text-blue-500">
                {item.id}
            </div>

            <div className="col-span-6 flex items-center gap-3">
                <span className="font-medium text-gray-700">
                    {formatDate(item.showDate)}
                </span>
            </div>

            <div className="col-span-3 flex justify-end gap-2">
                <button
                    onClick={onEdit}
                    className="md:p-2 p-1 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors border border-blue-100 cursor-pointer"
                    title="Cập nhật"
                >
                    <Pencil size={16} />
                </button>

                <button
                    onClick={onDelete}
                    className="md:p-2 p-1 rounded bg-red-50 text-red-600 hover:bg-red-100 transition-colors border border-red-100 cursor-pointer"
                    title="Xóa"
                >
                    <Trash2 size={16} />
                </button>
            </div>
        </div>
    );
};

export default ShowtimeDateItem;