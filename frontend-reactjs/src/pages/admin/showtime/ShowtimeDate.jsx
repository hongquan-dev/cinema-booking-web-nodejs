import { useState, useEffect } from 'react';
import { Plus, RotateCw, Trash2, Menu, ChevronLeft, Clock } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import ShowtimeDateItem from '../../../components/admin/table/ShowtimeDateItem';
import movieShowDateApi from '../../../services/movieShowDateApi';
import useConfirm from '../../../hooks/useConfirm';
import useNotification from '../../../hooks/useNotification';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import ShowtimeDateDialog from '../../../components/admin/common/ShowtimeDateDialog';

export default function ShowtimeDate() {
    const [showDates, setShowDates] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isError, setError] = useState(false);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [dialogData, setDialogData] = useState({ id: null, date: '', title: '' });
    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotification();

    const breadcrumbPaths = ["Quản lí lịch chiếu", "Danh sách ngày chiếu"];

    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // --- Fetch Data ---
    const fetchShowDates = async () => {
        setLoading(true);
        try {
            const response = await movieShowDateApi.getAll();
            setShowDates(response.data || []);
            setError(false);
        } catch (error) {
            console.error("Error fetching dates:", error);
            setError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchShowDates();
    }, []);

    const handleRefresh = () => {
        fetchShowDates();
    };

    // Open dialog to create
    const handleOpenAddDialog = () => {
        setDialogData({ id: null, date: '', title: 'Thêm ngày chiếu' });
        setIsDialogOpen(true);
    };

    // Open dialog to update
    const handleOpenUpdateDialog = (id, currentDate) => {
        setDialogData({ id, date: currentDate, title: 'Cập nhật ngày chiếu' });
        setIsDialogOpen(true);
    };

    // --- Handlers ---
    const handleSaveDate = async (newDateValue) => {
        try {
            if (dialogData.id) {
                await movieShowDateApi.update(dialogData.id, { showDate: newDateValue });
                notify('Thành công', 'Đã cập nhật ngày chiếu', 'success');
            } else {
                await movieShowDateApi.create({ showDate: newDateValue });
                notify('Thành công', 'Đã thêm ngày chiếu mới', 'success');
            }
            fetchShowDates();
        } catch (error) {
            notify('Thất bại', 'Không thể thêm ngày chiếu', 'error');
        }
    };

    const handleDeleteDate = async (id) => {
        const isConfirmed = await confirm("Xác nhận", "Bạn có chắc muốn xóa ngày này không?", "danger");
        if (isConfirmed) {
            try {
                await movieShowDateApi.delete(id);
                notify('Thành công', 'Đã xóa ngày chiếu', 'success');
                fetchShowDates();
            } catch (error) {
                notify('Thất bại', 'Không thể xóa ngày chiếu', 'error');
            }
        }
    };

    const handleDeleteAll = async () => {
        const isConfirmed = await confirm("Cảnh báo", "Bạn có chắc chắn muốn xóa tất cả ngày chiếu không?", "danger");
        if (isConfirmed) {
            try {
                await movieShowDateApi.deleteAll();
                notify('Thành công', 'Đã dọn dẹp toàn bộ danh sách', 'success');
                fetchShowDates();
            } catch (error) {
                notify('Thất bại', 'Không thể xóa tất cả', 'error');
            }
        }
    };

    const headerClass = "grid grid-cols-12 gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider";

    return (
        <div className="flex flex-col min-h-screen">
            {ConfirmComponent}
            {NotificationComponent}

            {/* Dialog Component */}
            <ShowtimeDateDialog
                isOpen={isDialogOpen}
                onClose={() => setIsDialogOpen(false)}
                onSave={handleSaveDate}
                initialDate={dialogData.date}
                title={dialogData.title}
            />

            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {/* Mobile Overlay */}
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                {/* Sidebar */}
                <aside className={`
                        bg-[#031428] text-white transition-all duration-300 ease-in-out 
                        ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                        fixed md:relative z-50 overflow-y-auto flex-none
                    `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    {/* Navigation Bar */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Clock} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton title="Tạo" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={handleOpenAddDialog} />
                            <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor={"white"} onClick={handleRefresh} />
                            <CustomButton title="Xóa tất cả" icon={Trash2} bgColor="bg-red-500" hoverColor="hover:bg-red-600" textColor={"white"} onClick={handleDeleteAll} disabled={loading || isError} />
                        </div>

                        {/* Main Content: Movie Table */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            {/* Table Header */}
                            <div className={headerClass}>
                                <div className="col-span-3">ID</div>
                                <div className="col-span-6">Ngày chiếu phim</div>
                                <div className="col-span-3 text-right">Thao tác</div>
                            </div>

                            {/* Table Body */}
                            <div className="flex flex-col relative flex-1 overflow-y-auto">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : showDates.length > 0 ? (
                                    showDates.map((item) => (
                                        <ShowtimeDateItem
                                            key={item.id}
                                            item={item}
                                            onEdit={() => handleOpenUpdateDialog(item.id, item.showDate)}
                                            onDelete={() => handleDeleteDate(item.id)}
                                        />
                                    ))
                                ) : (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy ngày chiếu nào phù hợp
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}