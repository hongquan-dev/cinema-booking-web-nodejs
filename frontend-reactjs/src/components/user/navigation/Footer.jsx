import { FaFacebook, FaYoutube } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { SiZalo } from 'react-icons/si';
import chplay from '../../../assets/application_store/chplay.png';
import apple from '../../../assets/application_store/png-clipart-google-play-and-app-store-logos-app-store-google-play-apple-apple-text-logo.png';
import boCongThuong from '../../../assets/certification.webp';

const Footer = () => {
    const navigate = useNavigate();

    const handleNavigate = (path) => {
        navigate(path);
        window.scrollTo(0, 0);
    };

    return (
        <footer className="bg-[#10141b] text-gray-400 border-t border-gray-800">
            <div className="max-w-6xl mx-auto flex flex-col items-center text-center md:space-y-8 space-y-6 pt-8 pb-20 md:pb-8 md:px-4 px-6">

                {/* 1. Top Navigation Links */}
                <div className="flex flex-wrap justify-center gap-4 md:gap-6 md:gap-10 md:text-[16px] text-[14px]">
                    {/* Chuyển từ <a> sang <span> hoặc <button> để tránh reload */}
                    <span onClick={() => handleNavigate('/policy')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Chính sách</span>
                    <span onClick={() => handleNavigate('/showtimes')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Lịch chiếu</span>
                    <span onClick={() => handleNavigate('/news')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Tin tức</span>
                    <span onClick={() => handleNavigate('/ticket-prices')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Giá vé</span>
                    <span onClick={() => handleNavigate('/faqs')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Hỏi đáp</span>
                    <span onClick={() => handleNavigate('/group-booking')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Đặt vé nhóm, tập thể</span>
                    <span onClick={() => handleNavigate('/contact')} className="cursor-pointer hover:text-red-600 transition-colors text-white">Liên hệ</span>
                </div>

                {/* 2. Social Media & App Downloads */}
                <div className="flex flex-wrap justify-center items-center gap-6">
                    {/* Social Icons */}
                    <div className="flex gap-4 mr-2 md:mr-0 mx-3">
                        <div className="bg-[#3b5998] p-1 rounded-md cursor-pointer text-white">
                            <FaFacebook className="text-2xl" />
                        </div>
                        <div className="bg-[#0068ff] p-1 rounded-md cursor-pointer text-white">
                            <SiZalo className="text-2xl" />
                        </div>
                        <div className="bg-[#ffffff] p-1 rounded-sm cursor-pointer text-red-500">
                            <FaYoutube className="text-2xl" />
                        </div>
                    </div>

                    {/* App Store / Google Play */}
                    <div className="flex gap-4">
                        <img
                            src={chplay}
                            alt="Get it on Google Play"
                            className="md:h-11 h-8 cursor-pointer object-contain rounded-md"
                        />
                        <img
                            src={apple}
                            alt="Download on the App Store"
                            className="md:h-11 h-8 cursor-pointer object-contain rounded-md"
                        />
                    </div>

                    {/* Bộ Công Thương Badge */}
                    <img
                        src={boCongThuong}
                        alt="Đã thông báo Bộ Công Thương"
                        className="md:h-14 h-10 cursor-pointer object-contain rounded-md"
                    />
                </div>

                {/* 3. Information Details */}
                <div className="space-y-2 text-[12px] md:text-[16px] leading-relaxed font-light text-white">
                    <p className="uppercase font-normal">Cơ quan chủ quản: BỘ VĂN HÓA, THỂ THAO VÀ DU LỊCH</p>
                    <p>Bản quyền thuộc Trung tâm Chiếu phim Quốc gia.</p>
                    <p>Giấy phép số: 275/GP- TTĐT ngày 01/01/2026 - Chịu trách nhiệm: Nguyễn Hồng Quân – Giám đốc.</p>
                    <p>Địa chỉ: Số 87 Láng Hạ, Phường Ô Chợ Dừa, TP.Hà Nội - Điện thoại: 0865.205.608</p>
                </div>

                {/* 4. Copyright */}
                <div className="text-[14px] text-white">
                    Copyright 2026. NCC All Rights Reservered. Dev by Nguyen Hong Quan
                </div>
            </div>
        </footer>
    );
};

export default Footer;