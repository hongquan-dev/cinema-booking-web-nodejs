import { useState } from 'react';
import { X, Plus, DoorOpen, LayoutGrid } from 'lucide-react';
import TextField from '../../../components/admin/input/TextField';
import InputForm from '../../../components/admin/input/SelectInput';
import CustomButton from '../../../components/admin/common/CustomButton';
import { RoomModel } from '../../../models/Room';
import roomApi from '../../../services/roomApi';
import useNotification from '../../../hooks/useNotification';
import { ROOM_TYPES } from '../../../enums/roomType';

const AddRoom = ({ isOpen, onClose, cinemaId, onRefresh }) => {
    /* --- State Management --- */
    const [roomData, setRoomData] = useState(new RoomModel({ cinemaId }));
    const [loading, setLoading] = useState(false);
    const { notify, NotificationComponent } = useNotification();

    const roomTypeOptions = Object.values(ROOM_TYPES);

    if (!isOpen) return null;

    const handleInputChange = (key, value) => {
        setRoomData(prev => {
            const newData = { ...prev, [key]: value };

            if (key === 'rowsCount' || key === 'colsCount') {
                const rows = parseInt(newData.rowsCount) || 0;
                const cols = parseInt(newData.colsCount) || 0;
                newData.totalSeats = rows * cols;
            }
            return newData;
        });
    };

    const handleSubmit = async () => {
        if (!roomData.name.trim()) {
            return await notify('Lỗi', 'Vui lòng nhập tên phòng', 'error');
        }
        if (!roomData.roomType) {
            return await notify('Lỗi', 'Vui lòng chọn loại phòng', 'error');
        }
        if (roomData.rowsCount <= 0 || roomData.colsCount <= 0) {
            return await notify('Lỗi', 'Số hàng và số cột phải lớn hơn 0', 'error');
        }
        if (roomData.rowsCount > 10 || roomData.colsCount > 20) {
            return await notify('Lỗi', 'Vượt quá quy mô tối đa (10x20)', 'error');
        }

        setLoading(true);
        try {
            const dataToSend = {
                name: roomData.name,
                roomType: roomData.roomType,
                rowsCount: parseInt(roomData.rowsCount),
                colsCount: parseInt(roomData.colsCount),
                totalSeats: parseInt(roomData.rowsCount) * parseInt(roomData.colsCount)
            };

            await roomApi.create(cinemaId, dataToSend);

            await notify('Thành công', 'Phòng chiếu và sơ đồ ghế đã được khởi tạo', 'success');

            onRefresh();
            onClose();
            setRoomData(new RoomModel({ cinemaId }));
        } catch (error) {
            notify('Lỗi hệ thống', 'Không thể tạo phòng chiếu', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
            {NotificationComponent}

            <div
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Modal Container */}
            <div className="relative bg-white w-full max-w-md rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">

                {/* Header Section */}
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                    <div className="flex items-center gap-3 text-[#4394C4]">
                        <DoorOpen size={26} strokeWidth={2.2} />
                        <h2 className="font-semibold text-lg text-gray-800">Thêm phòng chiếu</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-gray-200 rounded-full transition-colors cursor-pointer"
                    >
                        <X size={20} className="text-gray-500" />
                    </button>
                </div>

                {/* Form Body Section */}
                <div className="p-6 space-y-4">
                    {/* Basic Name Input */}
                    <TextField
                        title="Tên phòng chiếu"
                        placeholder="Ví dụ: Phòng 01, IMAX 02..."
                        value={roomData.name}
                        onChange={(val) => handleInputChange('name', val)}
                        required={!roomData.name.trim()}
                    />

                    {/* Room Type Selection: Now using InputForm for dropdown selection */}
                    <InputForm
                        isSelect={true}
                        title="Loại phòng"
                        placeholder="Chọn loại phòng..."
                        options={roomTypeOptions}
                        value={roomData.roomType ? [roomData.roomType] : []}
                        onSelect={(val) => handleInputChange('roomType', val)}
                        onRemove={() => handleInputChange('roomType', '')}
                        required={!roomData.roomType}
                        dropDownHeight='max-h-36'
                    />

                    {/* Dimensions: Grid 1x2 for Rows and Columns */}
                    <div className="grid grid-cols-2 gap-4">
                        <TextField
                            title="Số hàng (Max: 10)"
                            type="number"
                            placeholder="0"
                            value={roomData.rowsCount}
                            onChange={(val) => handleInputChange('rowsCount', val)}
                            required={!(Number(roomData.rowsCount) > 0)}
                        />
                        <TextField
                            title="Số cột (Max: 20)"
                            type="number"
                            placeholder="0"
                            value={roomData.colsCount}
                            onChange={(val) => handleInputChange('colsCount', val)}
                            required={!(Number(roomData.colsCount) > 0)}
                        />
                    </div>

                    {/* Summary Info: Real-time calculation of capacity */}
                    <div className="bg-blue-50 p-3 rounded-lg flex items-center gap-3 text-blue-800">
                        <LayoutGrid size={18} className="text-blue-500" />
                        <span className="text-sm font-medium">
                            Tổng quy mô: <strong className="text-blue-700">{roomData.totalSeats || 0} ghế</strong>
                        </span>
                    </div>
                </div>

                {/* Modal Footer: Action Buttons */}
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors cursor-pointer rounded-md hover:bg-gray-100"
                    >
                        Hủy
                    </button>
                    <CustomButton
                        title={"Xác nhận"}
                        icon={Plus}
                        bgColor="bg-[#4394C4]"
                        hoverColor="hover:bg-[#367da8]"
                        textColor="white"
                        onClick={handleSubmit}
                        disabled={loading}
                    />
                </div>
            </div>
        </div>
    );
};

export default AddRoom;
