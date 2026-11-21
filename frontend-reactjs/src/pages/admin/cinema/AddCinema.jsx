import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import TextField from '../../../components/admin/input/TextField';
import { ChevronLeft, Plus, Menu, Landmark, Info, AlertCircle, CheckCircle2 } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import useNotification from '../../../hooks/useNotification';
import { CinemaModel } from '../../../models/Cinema';
import cinemaApi from '../../../services/cinemaApi';

export default function AddCinema() {
    /* --- State Management --- */
    const [cinemaData, setCinemaData] = useState(new CinemaModel());
    const { notify, NotificationComponent } = useNotification();
    const navigate = useNavigate();

    /* --- Sidebar Persistence Logic --- */
    const breadcrumbPaths = ["Quản lí rạp phim", "Tạo rạp phim"];
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    /* --- Input Handlers --- */
    const handleInputChange = (key, value) => {
        setCinemaData(prev => ({
            ...prev,
            [key]: value
        }));
    };

    /* --- API Submission Logic --- */
    const handleClickAddCinemaButton = async () => {
        if (!cinemaData.name.trim()) return await notify('Lỗi nhập liệu', 'Vui lòng nhập tên rạp', 'error');
        if (!cinemaData.address.trim()) return await notify('Lỗi nhập liệu', 'Vui lòng nhập địa chỉ', 'error');
        if (!cinemaData.phoneNumber.trim()) return await notify('Lỗi nhập liệu', 'Vui lòng nhập số điện thoại', 'error');

        const isAllDigits = /^\d+$/.test(cinemaData.phoneNumber);

        if (!isAllDigits) {
            return await notify('Lỗi nhập liệu', 'Số điện thoại chỉ được chứa các ký tự số', 'error');
        }

        if (cinemaData.phoneNumber.length > 10) {
            return await notify('Lỗi nhập liệu', 'Số điện thoại không được vượt quá 10 số', 'error');
        }

        try {
            const dataToSend = {
                name: cinemaData.name,
                address: cinemaData.address,
                phoneNumber: cinemaData.phoneNumber
            };

            await cinemaApi.create(dataToSend);
            await notify('Thành công', 'Rạp phim đã được tạo', 'success');
            navigate('/admin/cinemas/list');
        } catch (error) {
            notify('Lỗi hệ thống', 'Không thể tạo rạp phim', 'error');
        }
    };

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}

            {/* Header section */}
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

                {/* Sidebar Navigation */}
                <aside className={`
                    bg-[#031428] text-white transition-all duration-300 ease-in-out 
                    ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                    fixed md:relative z-50 overflow-y-auto flex-none
                `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                {/* Main Content Area */}
                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">

                    {/* Breadcrumbs and Sidebar Toggle */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Landmark} />
                    </div>

                    {/* White Container Card */}
                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Top Sticky Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-200 bg-white">
                            <CustomButton title="Quay lại" icon={ChevronLeft} bgColor="bg-white" hoverColor="hover:bg-gray-200" textColor={"black"} onClick={() => navigate("/admin/cinemas/list")} />
                            <CustomButton title="Tạo rạp phim" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={handleClickAddCinemaButton} />
                        </div>

                        <div className={`mt-8 flex flex-col ${isSidebarOpen ? 'min-[1350px]:flex-row' : 'min-[1100px]:flex-row'} gap-10`}>
                            {/* Left Column: Cinema Form (Max width restricted for better readability) */}
                            <div className="w-full lg:max-w-2xl space-y-3">
                                <div className="min-h-20">
                                    <TextField
                                        title={"Tên Rạp Phim"}
                                        placeholder={"Nhập tên rạp (ví dụ: Beta Cinemas Thanh Xuân)"}
                                        value={cinemaData.name}
                                        onChange={(val) => handleInputChange('name', val)}
                                        required={!cinemaData.name.trim()}
                                    />
                                </div>

                                <div className="min-h-20">
                                    <TextField
                                        title={"Địa chỉ chi tiết"}
                                        placeholder={"Số 1, đường ABC, quận XYZ, Hà Nội..."}
                                        isTextArea={true}
                                        value={cinemaData.address}
                                        onChange={(val) => handleInputChange('address', val)}
                                        required={!cinemaData.address.trim()}
                                    />
                                </div>

                                <div className="w-full md:w-2/3 min-h-20">
                                    <TextField
                                        title={"Số điện thoại liên hệ"}
                                        placeholder={"Nhập số điện thoại bàn hoặc di động"}
                                        value={cinemaData.phoneNumber}
                                        onChange={(val) => handleInputChange('phoneNumber', val)}
                                        required={!cinemaData.phoneNumber.trim()}
                                    />
                                </div>
                            </div>

                            {/* Right Column: Tips & Guidelines (Drops below on small screens) */}
                            <div className="w-full lg:w-80 xl:w-96">
                                <div className="bg-blue-50/50 rounded-xl p-6 border border-blue-100 shadow-sm">
                                    <div className="flex items-center gap-2 text-blue-700 mb-4 border-b border-blue-100 pb-2">
                                        <Info size={18} strokeWidth={2.5} />
                                        <h3 className="font-bold text-sm uppercase tracking-wide">Hướng dẫn nhập liệu</h3>
                                    </div>

                                    <ul className="space-y-4">
                                        <li className="flex gap-3 text-sm text-gray-700 leading-snug">
                                            <CheckCircle2 size={16} className="text-blue-500 shrink-0 mt-0.5" />
                                            <span><strong>Tên rạp:</strong> Nên bao gồm thương hiệu và khu vực để khách hàng dễ nhận diện.</span>
                                        </li>
                                        <li className="flex gap-3 text-sm text-gray-700 leading-snug">
                                            <CheckCircle2 size={16} className="text-blue-500 shrink-0 mt-0.5" />
                                            <span><strong>Địa chỉ:</strong> Cần nhập chính xác để hỗ trợ tính năng chỉ đường sau này.</span>
                                        </li>
                                    </ul>

                                    <div className="mt-6 p-4 bg-amber-50 rounded-lg border border-amber-100 flex gap-3 italic">
                                        <AlertCircle size={16} className="text-amber-500 shrink-0 mt-0.5" />
                                        <p className="text-[12px] text-amber-900 leading-relaxed">
                                            Sau khi tạo rạp, bạn có thể thiết lập thêm <strong>Cấu trúc ghế</strong> trong phần quản lý phòng.
                                        </p>
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
