import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { useNavigate } from 'react-router-dom';

const GroupBookingPage = () => {
    const navigate = useNavigate();
    return (
        <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
            <HeaderClient />
            <main className="max-w-2xl mx-auto mt-4 md:mt-6 px-4 md:px-0 pb-10 flex-grow text-white">
                <div className="flex flex-col items-center justify-center text-center max-w-2xl w-full mt-10 mb-10">
                    <h2 className="text-xl md:text-2xl font-semibold text-gray-300 mb-3">
                        Hiện tính năng này sẽ sớm ra mắt
                    </h2>

                    <p className="text-gray-500 max-w-sm leading-relaxed mb-8">
                        Tính năng đặt vé nhóm và tổ chức sự kiện đang được chúng tôi hoàn thiện.
                        Chúng tôi sẽ sớm ra mắt để phục vụ quý khách hàng tốt nhất!
                    </p>

                    <button
                        onClick={() => navigate("/homepage")}
                        className="px-8 py-3 bg-transparent border border-gray-700 cursor-pointer hover:border-[#e51932] hover:text-[#e51932] rounded-full transition-all duration-300 text-sm font-medium tracking-wider"
                    >
                        Quay lại trang chủ
                    </button>
                </div>
            </main>
            <Footer />
        </div>
    );
};

export default GroupBookingPage;