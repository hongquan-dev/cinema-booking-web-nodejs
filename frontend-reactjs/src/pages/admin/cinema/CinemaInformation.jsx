import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import TextField from '../../../components/admin/input/TextField';
import { ChevronLeft, Menu, Landmark, AlertCircle, Trash2, Save } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import { CinemaModel } from '../../../models/Cinema';
import cinemaApi from '../../../services/cinemaApi';
import MapPreviewCard from '../../../components/admin/common/MapPreviewCard';
import RoomTable from '../room/RoomTable';

export default function CinemaInformation() {
    /* --- State Management --- */
    const [cinemaData, setCinemaData] = useState(new CinemaModel());
    const [loading, setLoading] = useState(true);
    const [checkError, setCheckError] = useState(false);
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();
    const navigate = useNavigate();
    const { id } = useParams();

    /* --- Sidebar Persistence Logic --- */
    const breadcrumbPaths = ["Quản lí rạp phim", "Danh sách rạp phim", "Chi tiết rạp phim"];
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    /* --- Fetch Cinema Data --- */
    useEffect(() => {
        const fetchCinemaDetail = async () => {
            try {
                const response = await cinemaApi.getById(id);
                setCinemaData(response.data);
                setLoading(true);
                setCheckError(false);
            } catch (error) {
                notify('Lỗi hệ thống', 'Không thể lấy thông tin rạp phim', 'error');
                setCheckError(true);
            }
            finally {
                setLoading(false);
            }
        };
        if (id) fetchCinemaDetail();
    }, [id, navigate]);

    /* --- Input Handlers --- */
    const handleInputChange = (key, value) => {
        if (key === 'phoneNumber') {
            const sanitizedValue = value.replace(/\D/g, '').slice(0, 10);
            setCinemaData(prev => ({ ...prev, [key]: sanitizedValue }));
        } else {
            setCinemaData(prev => ({ ...prev, [key]: value }));
        }
    };

    /* --- API Submission Logic --- */
    const handleClickUpdateCinemaButton = async () => {
        if (!cinemaData.name.trim()) return await notify('Lỗi nhập liệu', 'Vui lòng nhập tên rạp', 'error');
        if (!cinemaData.address.trim()) return await notify('Lỗi nhập liệu', 'Vui lòng nhập địa chỉ', 'error');
        if (!cinemaData.phoneNumber.trim()) return await notify('Lỗi nhập liệu', 'Vui lòng nhập số điện thoại', 'error');

        try {
            const isConfirmed = await confirm("Xác nhận cập nhật", "Bạn có chắc chắn muốn cập nhật thông tin rạp phim này không?", "info");
            if (isConfirmed) {
                setLoading(true);
                await cinemaApi.update(id, cinemaData);
                await notify('Thành công', 'Thông tin rạp phim đã được cập nhật!', 'success');
                setLoading(false);
            }
        } catch (error) {
            notify('Lỗi hệ thống', 'Không thể cập nhật rạp phim', 'error');
        }
    };

    const handleClickDeleteCinemaButton = async () => {
        const isConfirmed = await confirm("Xác nhận xóa", "Bạn có chắc chắn muốn xóa rạp này?", "danger");
        if (isConfirmed) {
            try {
                await cinemaApi.delete(id);
                await notify('Thành công', 'Đã xóa rạp phim', 'success');
                navigate('/admin/cinemas/list');
            } catch (error) {
                notify('Lỗi hệ thống', 'Không thể xóa rạp phim', 'error');
            }
        }
    };

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}
            {ConfirmComponent}

            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">

                {isSidebarOpen && (
                    <div
                        className="fixed inset-0 bg-black/50 z-40 md:hidden"
                        onClick={() => setIsSidebarOpen(false)}
                    />
                )}

                <aside className={`bg-[#031428] text-white transition-all duration-300 ease-in-out ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} fixed md:relative z-50 overflow-y-auto flex-none`}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Landmark} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2 shadow-sm">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-200 bg-white">
                            <CustomButton title="Quay lại" icon={ChevronLeft} bgColor="bg-white" hoverColor="hover:bg-gray-200" textColor={"black"} onClick={() => navigate("/admin/cinemas/list")} />
                            <CustomButton title="Cập nhật" icon={Save} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={handleClickUpdateCinemaButton} disabled={loading || checkError} />
                            <CustomButton title="Xóa" icon={Trash2} bgColor="bg-red-500" hoverColor="hover:bg-red-600" textColor={"white"} onClick={handleClickDeleteCinemaButton} disabled={loading || checkError} />
                        </div>

                        {/* Content Layout: Responsive breakpoint at 1300px */}
                        <div className="mt-4 flex flex-col min-[1000px]:flex-row gap-10">

                            {/* Left: Cinema Data Form */}
                            <div className="w-full lg:max-w-2xl space-y-4">
                                <TextField
                                    title={"Tên Rạp Phim"}
                                    value={cinemaData.name}
                                    placeholder={"Lỗi hệ thống"}
                                    onChange={(val) => handleInputChange('name', val)}
                                    required={!cinemaData.name.trim()}
                                />
                                <TextField
                                    title={"Địa chỉ chi tiết"}
                                    isTextArea={true}
                                    value={cinemaData.address}
                                    onChange={(val) => handleInputChange('address', val)}
                                    required={!cinemaData.address.trim()}
                                    placeholder="Lỗi hệ thống"
                                />
                                <div className="w-full md:w-1/2">
                                    <TextField
                                        title={"Số điện thoại liên hệ"}
                                        value={cinemaData.phoneNumber}
                                        placeholder="Lỗi hệ thống"
                                        onChange={(val) => handleInputChange('phoneNumber', val)}
                                        required={cinemaData.phoneNumber.length !== 10}
                                    />
                                </div>

                                <div className="hidden min-[1100px]:flex mt-6 p-4 bg-amber-50 rounded-lg border border-amber-100 gap-3">
                                    <AlertCircle size={18} className="text-amber-500 shrink-0 mt-0.5" />
                                    <div className="text-[12px] text-amber-900 leading-relaxed italic">
                                        <p className="font-bold mb-1">Lưu ý cho Admin:</p>
                                        Bản đồ bên cạnh sẽ tự động lấy dữ liệu từ ô "Địa chỉ chi tiết". Hãy đảm bảo địa chỉ đủ rõ ràng (Bao gồm Tên Rạp, Quận/Huyện, Tỉnh/Thành phố).
                                    </div>
                                </div>
                            </div>

                            {/* Right: Integrated Map Preview Component */}
                            <div className="hidden md:flex w-full min-[1000px]:w-112.5 flex-none">
                                <div className="sticky top-4">
                                    <MapPreviewCard
                                        key={cinemaData.address}
                                        address={cinemaData.address}
                                        height="275px"
                                        cinemaName={cinemaData.name}
                                    />
                                </div>
                            </div>

                        </div>
                        <div className="mt-5 pb-3 border-t-2 border-gray-300 pt-5">
                            <RoomTable cinemaId={cinemaData.id} disable={loading || checkError} />
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
