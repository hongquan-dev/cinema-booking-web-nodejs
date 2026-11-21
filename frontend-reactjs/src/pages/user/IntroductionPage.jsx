import { useState } from 'react';
import HeaderClient from '../../components/user/navigation/HeaderClient';
import Footer from '../../components/user/navigation/Footer';
import useConfirm from '../../hooks/useConfirm';
import useNotification from '../../hooks/useNotification';
import Intro1 from '../../assets/introduction/intro1.png';
import Intro2 from '../../assets/introduction/intro2.png';
import Intro3 from '../../assets/introduction/intro3.png';
import Service1 from '../../assets/introduction/Service1.jpg';
import Service2 from '../../assets/introduction/Service2.jpg';
import Service3 from '../../assets/introduction/Service3.jpg';
import Cinema1 from '../../assets/introduction/cinema1.jpg';
import Cinema2 from '../../assets/introduction/cinema2.jpg';

const IntroductionPage = () => {
    const tabs = [
        { id: 'introduction', label: 'Giới thiệu' },
        { id: 'service', label: 'Dịch vụ' },
        { id: 'cinema', label: 'Phòng chiếu - Nhà hát' },
    ];
    const [activeTab, setActiveTab] = useState('introduction');

    const renderIntroduction = () => (
        <div className="animate-fadeIn">
            {/* Text Content */}
            <div className="leading-relaxed text-sm md:text-base space-y-4 mb-8 justify-center">
                <p>
                    Trung tâm Chiếu phim Quốc gia (tên giao dịch quốc tế là National Cinema Center) là đơn vị sự nghiệp công lập,
                    trực thuộc Bộ Văn hóa, Thể thao và Du lịch, có chức năng tổ chức chiếu phim phục vụ các nhiệm vụ chính trị, xã hội,
                    hợp tác quốc tế; trưng bày điện ảnh; điều tra xã hội học về nhu cầu khán giả để phục vụ cho công tác định hướng
                    phát triển ngành điện ảnh.
                </p>
                <ul className="list-none space-y-1 ml-2 md:ml-5">
                    <li><span className="font-semibold text-white">Ngày thành lập:</span> 01/01/2026</li>
                    <li><span className="font-semibold text-white">Trụ sở:</span> Số 87 Láng Hạ, Phường Ô Chợ Dừa, TP.Hà Nội</li>
                    <li><span className="font-semibold text-white">Website:</span> www.chieuphimquocgia.com.vn</li>
                    <li><span className="font-semibold text-white">Email:</span> hongquan272005@gmail.com</li>
                    <li><span className="font-semibold text-white">Số điện thoại:</span> 0865.205.608</li>
                </ul>
            </div>

            {/* Side by Side Images */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                <div className="aspect-video bg-gray-800 overflow-hidden">
                    <img
                        src={Intro1}
                        alt="NCC Outer"
                        className="w-full h-full object-cover"
                    />
                </div>
                <div className="aspect-video bg-gray-800 overflow-hidden">
                    <img
                        src={Intro2}
                        alt="NCC Interior"
                        className="w-full h-full object-cover"
                    />
                </div>
            </div>

            {/* Organization Chart Section */}
            <div className="mt-6 md:mt-12">
                <h3 className="text-white font-bold mb-5 text-md">Bộ máy tổ chức của Trung tâm Chiếu phim Quốc gia</h3>
                <div className="aspect-video overflow-hidden">
                    <img
                        src={Intro3}
                        alt="NCC Interior"
                        className="w-full h-full object-cover"
                    />
                </div>
            </div>
        </div>
    );

    const renderService = () => (
        <div className="animate-fadeIn">
            {/* Text Content */}
            <div className="leading-relaxed text-sm md:text-base mb-8 justify-center">
                <p>
                    Trung tâm Chiếu phim Quốc gia là một địa chỉ quen thuộc và yêu mến đối với những người yêu điện ảnh Thủ đô và cả nước, là điểm đến giải trí cực kỳ hấp dẫn dành cho mọi lứa tuổi với nhiều hoạt động dịch vụ đa dạng.
                </p>
                <p className="font-bold mt-3 mb-1">1. Hoạt động điện ảnh:</p>
                <ul className="list-none space-y-1 ml-2 md:ml-5">
                    <li><span className="text-white">- Chiếu phim phục vụ các nhiệm vụ chính trị, xã hội.</span></li>
                    <li><span className="text-white">- Tổ chức, thực hiện Liên hoan phim, Tuần lễ phim trong nước, Khu vực và Quốc tế.</span></li>
                    <li><span className="text-white">- Chiếu phim phục vụ khán giả.</span></li>
                    <li><span className="text-white">- Phát hành và phổ biến phim bao gồm cả phim sử dụng ngân sách Nhà nước.</span></li>
                    <li><span className="text-white">- Trưng bày điện ảnh.</span></li>
                </ul>
            </div>

            {/* Side by Side Images */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                <div className="aspect-video bg-gray-800 overflow-hidden">
                    <img
                        src={Service1}
                        alt="NCC Outer"
                        className="w-full h-full object-cover"
                    />
                </div>
                <div className="aspect-video bg-gray-800 overflow-hidden">
                    <img
                        src={Service2}
                        alt="NCC Interior"
                        className="w-full h-full object-cover"
                    />
                </div>
            </div>

            {/* Text Content */}
            <div className="leading-relaxed text-sm md:text-base mb-8 justify-center">
                <p className="font-bold mt-5 mb-1">2. Dịch vụ khác:</p>
                <ul className="list-none space-y-1 ml-2 md:ml-5">
                    <li><span className="text-white">- Tổ chức sự kiện (Sự kiện, hội nghị hội thảo, ra mắt phim...).</span></li>
                    <li><span className="text-white">- Vui chơi giải trí.</span></li>
                    <li><span className="text-white">- Ẩm thực.</span></li>
                    <li><span className="text-white">- Quảng cáo thương mại.</span></li>
                </ul>
            </div>

            {/* Side by Side Images */}
            <div>
                <img
                    src={Service3}
                    alt="NCC Outer"
                    className="w-full h-full object-cover"
                />
            </div>
        </div>
    );

    const renderCinema = () => (
        <div className="animate-fadeIn">
            {/* Text Content */}
            <div className="indent-8 leading-relaxed text-sm md:text-base mb-8 justify-center">
                <p>
                    Khu chiếu phim 3 tầng với 14 phòng chiếu, âm thanh, ánh sáng chất lượng cao, Trung tâm Chiếu phim Quốc gia trình chiếu được các thể loại phim: 2D, 3D, không gian rộng rãi, bắt mắt. Các phòng chiếu phim của Trung tâm có tổng cộng 2.365 chỗ ngồi với hơn 60 suất chiếu/ ngày. Phòng lớn nhất 402 chỗ, phòng nhỏ nhất 98 chỗ.
                </p>
                <p>
                    Hàng năm, Trung tâm Chiếu phim Quốc gia được đón tiếp nhiều đoàn khách tập thể đến xem phim từ các Trường Mẫu giáo, Tiểu học, THCS, THPT, đơn vị, công ty . . . quy mô phục vụ lên tới hơn 2000 khách/lượt. Các đối tác thân thiết của Trung tâm xem phim thường xuyên tại đây như trường Tiểu học Đoàn Thị Điểm, trường THCS Đoàn Thị Điểm, trường liên cấp Vinschool, trường Tiểu học Newton Goldmark, trường Tiểu học I-sắc Niu-tơn...
                </p>
            </div>

            {/* Side by Side Images */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
                <div className="aspect-video bg-gray-800 overflow-hidden">
                    <img
                        src={Cinema2}
                        alt="NCC Outer"
                        className="w-full h-full object-cover"
                    />
                </div>
                <div className="aspect-video bg-gray-800 overflow-hidden">
                    <img
                        src={Cinema1}
                        alt="NCC Interior"
                        className="w-full h-full object-cover"
                    />
                </div>
            </div>

            {/* Text Content */}
            <div className="indent-8 leading-relaxed text-sm md:text-base mt-5 justify-center">
                <p>Khu trưng bày điện ảnh – Biểu diễn nghệ thuật – Tổ chức sự kiện là khối nhà 5 tầng, mặt tiền nằm phía đường Láng Hạ. Tầng 1, 3, 4 có khả năng phục vụ lên tới hơn 1000 chỗ là nơi chuyên tổ chức các sự kiện, hội nghị, hội thảo, họp báo, tiệc cưới, tri ân khách hàng, sinh nhật... Tầng 2 Nhà hát với sức chứa hơn 300 chỗ là nơi khán giả có thể thưởng thức các chương trình nghệ thuật tạp kỹ đặc sắc và các sự kiện, hội nghị, họp báo... Vào ngày 20/5/2025, Nhà hát chính thức ra mắt với tên gọi mới Nhà hát Ngôi sao, đánh dấu mốc 10 năm thành lập Nhà hát.</p>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col font-sans">
            <HeaderClient />

            <main className="max-w-7xl mx-auto w-full px-4 mt-4 md:mt-6 pb-10 flex-grow">
                <h1 className="text-[20px] md:text-[24px] font-bold text-center mb-3 md:mb-5">Giới thiệu</h1>

                {/* Navigation Tabs */}
                <div className="flex flex-wrap justify-center gap-3 mb-4 md:mb-6">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-5 py-2 rounded-full text-sm font-medium transition-all duration-300 cursor-pointer ${activeTab === tab.id
                                ? 'bg-[#f34444] text-white shadow-lg'
                                : 'bg-[#0d141c] border border-gray-800 text-gray-300 hover:border-gray-600 hover:bg-gray-800'
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                {activeTab === 'introduction' ? renderIntroduction() : (
                    <div className="text-center text-gray-500">
                    </div>
                )}

                {/* Tab Content */}
                {activeTab === 'service' ? renderService() : (
                    <div className="text-center text-gray-500">
                    </div>
                )}

                {/* Tab Content */}
                {activeTab === 'cinema' ? renderCinema() : (
                    <div className="text-center text-gray-500">
                    </div>
                )}
            </main>

            <Footer />
        </div>
    );
};

export default IntroductionPage;