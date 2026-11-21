import { useState, useEffect } from 'react';
import { X, Save, DoorOpen, LayoutGrid } from 'lucide-react';
import TextField from '../../../components/admin/input/TextField';
import CustomButton from '../../../components/admin/common/CustomButton';
import { RoomModel } from '../../../models/Room';
import roomApi from '../../../services/roomApi';
import useNotification from '../../../hooks/useNotification';

const EditRoom = ({ isOpen, onClose, room, onRefresh }) => {
    /* --- State Management --- */
    const [roomData, setRoomData] = useState(new RoomModel());
    const [loading, setLoading] = useState(false);
    const { notify, NotificationComponent } = useNotification();

    useEffect(() => {
        if (room) {
            setRoomData(new RoomModel(room));
        }
    }, [room, isOpen]);

    if (!isOpen) return null;

    /* --- Input Handlers --- */
    const handleInputChange = (key, value) => {
        setRoomData(prev => {
            const newData = { ...prev, [key]: value };
            if (key === 'rowsCount' || key === 'colsCount') {
                newData.totalSeats = (Number(newData.rowsCount) || 0) * (Number(newData.colsCount) || 0);
            }
            return newData;
        });
    };

    /* --- Submission Logic --- */
    const handleSubmit = async () => {
        if (!roomData.name?.trim()) return await notify('Lỗi', 'Vui lòng nhập tên phòng', 'error');
        if (!roomData.roomType?.trim()) return await notify('Lỗi', 'Vui lòng nhập loại phòng', 'error');

        const rows = Number(roomData.rowsCount);
        const cols = Number(roomData.colsCount);
        if (rows <= 0 || cols <= 0) {
            return await notify('Lỗi', 'Số hàng và số cột phải lớn hơn 0', 'error');
        }

        setLoading(true);

        const isConfirmed = await notify(
            'Xác nhận cập nhật',
            `Bạn có chắc muốn cập nhật phòng chiếu?`,
            'confirm'
        );
        if (!isConfirmed) {
            setLoading(false);
            return;
        }
        try {
            const dataToSend = {
                name: roomData.name.trim(),
                roomType: roomData.roomType.trim(),
                rowsCount: parseInt(rows),
                colsCount: parseInt(cols),
                totalSeats: rows * cols
            };

            // Use update API with room.id
            await roomApi.update(room.id, dataToSend);

            await notify('Thành công', 'Cập nhật thông tin phòng thành công', 'success');
            onRefresh();
            onClose();
        } catch (error) {
            notify('Lỗi hệ thống', 'Không thể cập nhật phòng chiếu', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-4">
            {NotificationComponent}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            <div className="relative bg-white w-full max-w-md rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                    <div className="flex items-center gap-3 text-amber-600">
                        <DoorOpen size={26} strokeWidth={2.2} />
                        <h2 className="font-semibold text-lg text-gray-800">Chỉnh sửa phòng chiếu</h2>
                    </div>
                    <button onClick={onClose} className="p-1.5 hover:bg-gray-200 rounded-full transition-colors cursor-pointer">
                        <X size={20} className="text-gray-500" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4">
                    <TextField
                        title="Tên phòng chiếu"
                        value={roomData.name}
                        onChange={(val) => handleInputChange('name', val)}
                        required={!roomData.name.trim()}
                    />
                    <TextField
                        title="Loại phòng"
                        value={roomData.roomType}
                        onChange={(val) => handleInputChange('roomType', val)}
                        required={!roomData.roomType.trim()}
                    />
                    <div className="grid grid-cols-2 gap-4">
                        <TextField
                            title="Số hàng (Max: 10)"
                            type="number"
                            value={roomData.rowsCount}
                            onChange={(val) => handleInputChange('rowsCount', val)}
                            required={!(Number(roomData.rowsCount) > 0)}
                        />
                        <TextField
                            title="Số cột (Max: 20)"
                            type="number"
                            value={roomData.colsCount}
                            onChange={(val) => handleInputChange('colsCount', val)}
                            required={!(Number(roomData.colsCount) > 0)}
                        />
                    </div>

                    <div className="bg-amber-50 p-3 rounded-lg flex items-center gap-3 text-amber-800 border border-amber-100">
                        <LayoutGrid size={18} className="text-amber-500" />
                        <span className="text-sm font-medium">
                            Quy mô sau cập nhật: <strong className="text-amber-700">{roomData.totalSeats} ghế</strong>
                        </span>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-600  cursor-pointer rounded-md hover:bg-gray-100">
                        Hủy
                    </button>
                    <CustomButton
                        title={"Lưu"}
                        icon={Save}
                        bgColor="bg-amber-500"
                        hoverColor="hover:bg-amber-600"
                        textColor="white"
                        onClick={handleSubmit}
                        disabled={loading}
                    />
                </div>
            </div>
        </div>
    );
};

export default EditRoom;
