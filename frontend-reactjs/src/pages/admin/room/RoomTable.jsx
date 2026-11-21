import { useState, useEffect, useCallback } from 'react';
import { Plus, RotateCw } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import RoomListItem from '../../../components/admin/table/RoomListItem';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';
import roomApi from '../../../services/roomApi';
import useConfirm from '../../../hooks/useConfirm';
import AddRoom from './AddRoom';
import EditRoom from './EditRoom';
import SeatLayoutDialog from './SeatLayoutDialog';
import useNotification from '../../../hooks/useNotification';

const RoomTable = ({ cinemaId, disable }) => {
    // --- State Management ---
    const [rooms, setRooms] = useState([]);
    const [loading, setLoading] = useState(false);

    const [isAddRoomOpen, setIsAddRoomOpen] = useState(false);
    const [isEditRoomOpen, setIsEditRoomOpen] = useState(false);
    const [selectedRoom, setSelectedRoom] = useState(null);

    // --- State for Seat Layout ---
    const [isLayoutOpen, setIsLayoutOpen] = useState(false);
    const [seatData, setSeatData] = useState([]);
    const [layoutLoading, setLayoutLoading] = useState(false);
    const [viewingRoom, setViewingRoom] = useState(null);

    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotification();
    const [pagination, setPagination] = useState({
        currentPage: 1,
        totalPages: 1,
        totalItems: 0,
        pageSize: 5
    });

    // --- Fetch data state ---
    const fetchRooms = useCallback(async (page) => {
        if (!cinemaId) return;

        setLoading(true);
        try {
            const response = await roomApi.getByCinema(cinemaId, page, pagination.pageSize);

            setRooms(response.rooms || []);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage,
                totalPages: response.totalPages,
                totalItems: response.totalItems,
                pageSize: response.pageSize || 10
            }));
        } catch (error) {
            console.error("Error fetching rooms:", error);
            setRooms([]);
        } finally {
            setLoading(false);
        }
    }, [cinemaId, pagination.pageSize]);


    useEffect(() => {
        fetchRooms(pagination.currentPage);
    }, [fetchRooms, pagination.currentPage]);

    // --- Event Handlers ---
    const handleRefresh = () => {
        if (pagination.currentPage === 1) {
            fetchRooms(1);
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handleRefreshCurrent = () => {
        fetchRooms(pagination.currentPage);
    };

    const handlePageChange = (newPage) => {
        setPagination(prev => ({ ...prev, currentPage: newPage }));
    };

    const handleClickDeleteButton = async (roomId) => {
        try {
            const isConfirmed = await confirm("Xác nhận xóa", "Bạn có chắc chắn muốn xóa phòng chiếu này không?", "danger");
            if (isConfirmed) {
                roomApi.delete(roomId).then(() => {
                    handleRefreshCurrent();
                }).catch(error => {
                    notify('Lỗi hệ thống', 'Không thể xóa phòng chiếu', 'error');
                });
            }
        } catch (error) {
            notify('Lỗi hệ thống', 'Không thể xóa phòng chiếu', 'error');
        }
    }

    const handleClickEditButton = (room) => {
        setSelectedRoom(room);
        setIsEditRoomOpen(true);
    }

    const handleShowLayout = async (room) => {
        setViewingRoom(room);
        setLayoutLoading(true);
        try {
            const response = await roomApi.getSeats(room.id);
            setSeatData(response.data || response);
            setIsLayoutOpen(true);
        } catch (error) {
            console.error("Error fetching seat layout:", error);
        } finally {
            setLayoutLoading(false);
        }
    };

    const handleSaveLayout = async (updatedSeats) => {
        try {
            const isConfirmed = await confirm("Xác nhận lưu", "Bạn có chắc chắn muốn lưu sơ đồ ghế đã chỉnh sửa không?", "primary");
            if (!isConfirmed) return;

            // Send the modified localSeats array to backend
            const response = await roomApi.updateSeats(updatedSeats);

            await notify('Thành công', 'Sơ đồ ghế đã được cập nhật', 'success');
            handleRefreshCurrent();
            setIsLayoutOpen(false);
        } catch (error) {
            console.error("Save error:", error);
        }
    };

    const handleAddRoom = () => {
        setIsAddRoomOpen(true);
        setPagination(prev => ({ ...prev, currentPage: 1 }));
    }

    const headerClass = "grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider sticky top-0 z-10";

    return (
        <div className="flex-1 overflow-y-auto bg-white rounded-md flex flex-col h-full px-5 py-2 shadow-sm border border-gray-100">
            {ConfirmComponent}
            {NotificationComponent}

            {/* Top Toolbar */}
            <div className="h-14 flex items-center justify-start sticky top-0 z-10 border-b border-gray-200 bg-white">
                <div className="flex gap-2">
                    <CustomButton
                        title="Tạo phòng chiếu"
                        icon={Plus}
                        bgColor="bg-[#4394C4]"
                        hoverColor="hover:bg-[#367da8]"
                        textColor={"white"}
                        onClick={handleAddRoom}
                        disabled={disable}
                    />
                    <CustomButton
                        title="Làm mới"
                        icon={RotateCw}
                        bgColor="bg-[#4dc3f7]"
                        hoverColor="hover:bg-[#3db0e3]"
                        textColor={"white"}
                        onClick={handleRefresh}
                        disabled={disable}
                    />
                </div>
            </div>

            {/* Dialog Add Room */}
            <AddRoom
                cinemaId={cinemaId}
                isOpen={isAddRoomOpen}
                onClose={() => setIsAddRoomOpen(false)}
                onRefresh={handleRefreshCurrent}
            />

            {/* Dialog Edit Room */}
            <EditRoom
                isOpen={isEditRoomOpen}
                onClose={() => {
                    setIsEditRoomOpen(false);
                    setSelectedRoom(null)
                }}
                room={selectedRoom}
                onRefresh={handleRefreshCurrent}
            />

            {/* Dialog Edit Seat Layout */}
            <SeatLayoutDialog
                isOpen={isLayoutOpen}
                onClose={() => setIsLayoutOpen(false)}
                roomName={viewingRoom?.name}
                seats={seatData}
                rows={viewingRoom?.rowsCount}
                cols={viewingRoom?.colsCount}
                onConfirm={handleSaveLayout}
            />

            <div className="flex-1 flex flex-col mt-3 overflow-hidden">
                {/* Table Header */}
                <div className={headerClass}>
                    <div className="col-span-6 md:col-span-4">Tên phòng chiếu</div>
                    <div className="hidden lg:block lg:col-span-2">Loại phòng</div>
                    <div className="hidden md:block md:col-span-2 text-center md:text-left">Tổng số ghế</div>
                    <div className="hidden xl:block xl:col-span-2">Số hàng</div>
                    <div className="hidden 2xl:block 2xl:col-span-1">Số cột</div>
                    <div className="col-span-4 md:col-span-1 text-right">Thao tác</div>
                </div>

                {/* Table Body */}
                <div className="flex flex-col relative min-h-75 flex-1 overflow-y-auto">
                    {loading ? (
                        <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                            <RotateCw className="animate-spin text-blue-500" size={32} />
                        </div>
                    ) : rooms.length > 0 ? (
                        rooms.map((room) => (
                            <RoomListItem
                                key={room.id}
                                roomId={room.id}
                                name={room.name}
                                roomType={room.roomType}
                                totalSeats={room.totalSeats}
                                rowsCount={room.rowsCount}
                                colsCount={room.colsCount}
                                onShowLayout={() => handleShowLayout(room)}
                                onEdit={() => handleClickEditButton(room)}
                                onDelete={() => handleClickDeleteButton(room.id)}
                            />
                        ))
                    ) : (
                        <div className="p-10 text-center text-gray-500 italic">
                            Không tìm thấy phòng chiếu nào phù hợp
                        </div>
                    )}
                </div>
            </div>

            {/* Bottom Pagination: Reusing the standard component */}
            <PaginationFooter
                pagination={pagination}
                onPageChange={handlePageChange}
                unitName="phòng"
            />
        </div>
    );
};

export default RoomTable;
