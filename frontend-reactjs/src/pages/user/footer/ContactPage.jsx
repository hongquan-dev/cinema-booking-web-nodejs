import MapPreviewCard from '../../../components/admin/common/MapPreviewCard';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';

const ContactPage = () => {
    const address = "Trung tâm Chiếu phim Quốc gia";
    const cinemaName = "Trung tâm Chiếu phim Quốc gia";

    return (
        <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
            <HeaderClient />
            <main className="max-w-7xl mx-auto mt-4 md:mt-6 px-4 md:px-0 pb-10 flex-grow text-white">
                <div className="text-center mb-4 md:mb-6">
                    <h1 className="text-[20px] md:text-[24px] font-bold">
                        Liên hệ
                    </h1>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    {/* Row 1: Contact Information */}
                    <div className="text-gray-300 space-y-6 text-[16px]">
                        <div>
                            <h3 className="font-bold text-white mb-1 uppercase">Trụ sở</h3>
                            <p>{address}</p>
                        </div>

                        <div>
                            <h3 className="font-bold text-white mb-1 uppercase">Hỗ trợ khách hàng</h3>
                            <p>Hotline: <span className="text-white">0865.205.608</span></p>
                            <p>Zalo: <a href="https://oa.zalo.me/ttcpqg" className="text-blue-400 hover:underline">https://oa.zalo.me/ttcpqg</a></p>
                            <p>Giờ làm việc: <span className="text-white">8:00 - 22:00</span></p>
                            <p>Tất cả các ngày bao gồm cả Lễ tết</p>
                        </div>

                        <div>
                            <h3 className="font-bold text-white mb-1 uppercase">Liên hệ quảng cáo, tổ chức sự kiện, thuê rạp</h3>
                            <p>Phòng dịch vụ</p>
                            <p>Hotline: <span className="text-white">0865.205.608</span></p>
                        </div>

                        <div>
                            <h3 className="font-bold text-white mb-1 uppercase">Liên hệ mua vé hợp đồng</h3>
                            <p>Phòng Chiếu phim và Trưng bày Điện ảnh</p>
                            <p>Hotline: <span className="text-white">0865.205.608</span></p>
                        </div>
                    </div>

                    {/* Row 2: Map */}
                    <div className="w-full">
                        <MapPreviewCard
                            address={address}
                            cinemaName={cinemaName}
                            height="300px"
                        />
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
};

export default ContactPage;