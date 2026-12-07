import { useState } from 'react';
import { FaChevronDown } from 'react-icons/fa';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';

const faqData = [
    {
        question: "Các câu hỏi liên quan đến thẻ thành viên U22",
        answer: "1. Ai có thể đăng ký thẻ U22?\n- Tất cả các khán giả từ 22 tuổi trở xuống.\n\n2. Không có thẻ học sinh/sinh viên thì có đăng ký được không?\n- Bạn có thể dùng CCCD (còn hạn) để đăng ký.\n- Với học sinh/sinh viên chưa có thẻ trường thì nhớ mang CCCD theo.\n- Trẻ em dưới 14 tuổi chưa có CCCD thì phải có mặt tại quầy để xác nhận là được.\n\n3. Làm thẻ U22 có mất phí không?\n- Miễn phí 100% luôn. Làm càng sớm, xem phim càng rẻ.",
    },
    {
        question: "Cách thức mua vé online và nhận mã vé nhanh chóng",
        answer: "Bạn có thể mua vé qua 3 hình thức chính:\n\n1. Qua App hoặc Website NCC:\n- Đăng nhập tài khoản > Chọn phim > Chọn ngày/giờ chiếu > Chọn ghế > Tiến hành thanh toán.\n\n2. Qua Ví điện tử/App Ngân hàng:\n- Đăng nhập App ngân hàng > Chọn mục mua vé xem phim > Chọn NCC (55k) > Chọn phim, giờ chiếu, ghế > Thanh toán.\n\n*Lưu ý: Bạn có 15 phút để thanh toán trước khi hệ thống tự động hủy.\n\nCách nhận mã vé:\n- Mã QR: Dùng hình ảnh quét trực tiếp tại phòng chiếu.\n- Mã CODE: Cần in vé giấy tại máy bán vé tự động trước khi vào rạp.\n\nThông tin vé sẽ được gửi qua:\n- Trực tiếp trên App/Website (mục Vé đã mua).\n- Email.\n- Tin nhắn SMS."
    },
    {
        question: "Xem phim tại NCC cần tuân thủ các quy định nào?",
        answer: "Để đảm bảo trải nghiệm xem phim tốt nhất, quý khách vui lòng tuân thủ các quy định sau:\n\n- Giờ giấc & Văn hóa: Không vào muộn quá 20 phút, không hút thuốc, không gây ảnh hưởng đến người xung quanh, tắt chuông điện thoại và không sử dụng trong khi xem.\n- An toàn & Nội quy: Không mang thú nuôi, không ăn kẹo cao su, không mang đồ ăn/uống từ bên ngoài (chỉ được mang bắp và nước vào phòng chiếu), bảo quản tài sản cá nhân.\n- Quy định về độ tuổi (P, K, T13, T16, T18, C): Khán giả bắt buộc phải chứng thực được độ tuổi phù hợp thông qua giấy tờ tùy thân có ảnh và ngày tháng năm sinh (CCCD, thẻ học sinh, giấy khai sinh...). Ban quản lý có quyền từ chối bán vé hoặc từ chối cho vào rạp nếu không đáp ứng đúng yêu cầu.\n- Quy định khung giờ: Không bán vé cho trẻ em dưới 13 tuổi với suất chiếu kết thúc sau 22h00 và dưới 16 tuổi với suất chiếu sau 23h00.\n\n*Lưu ý: Mọi vi phạm về độ tuổi và khung giờ chiếu phim sẽ bị xử lý theo quy định tại Nghị định 128/2022/NĐ-CP và Thông tư 05/2023/TT-BVHTTDL."
    },
    {
        question: "Không áp dụng các chế độ ưu đãi, chương trình khuyến mại vào thời gian nào?",
        answer: "Không áp dụng các chế độ ưu đãi, các chương trình khuyến mại vào các ngày 20/10, 20/11, Halloween 31/10, các ngày Lễ, Tết, suất chiếu sớm và suất chiếu đặc biệt.",
    },
    {
        question: "Vé đã thanh toán có thể hủy hoặc thay đổi không?",
        answer: "Không hỗ trợ hủy hoặc thay đổi vé đã thanh toán.",
    },
    {
        question: "Liên hệ với ai trong trường hợp thuê phòng tổ chức Hội nghị và các dịch vụ khác?",
        answer: "Liên hệ thuê phòng tổ chức Hội nghị, làm văn phòng, quảng cáo và các dịch vụ khác: 0865.205.608 (Phòng Dịch vụ).",
    },
    {
        question: "Phòng chiếu có màn ảnh lớn nhất Việt Nam là phòng số mấy?",
        answer: "Phòng chiếu có màn ảnh lớn nhất tại Trung tâm Chiếu phim Quốc gia là Phòng chiếu số 1 (Phòng chiếu lớn).",
    },
    {
        question: "Có các hình thức bán vé nào?",
        answer: "Hiện tại NCC cung cấp 2 hình thức mua vé:\n- Online: Thông qua Website hoặc App NCC (Khuyên dùng để chọn chỗ ngồi tốt nhất).\n- Tại rạp: Mua trực tiếp tại quầy vé của trung tâm.",
    },
    {
        question: "Khi nào phải áp dụng giá vé ngày Lễ, Tết?",
        answer: "Giá vé ngày Lễ, Tết được áp dụng theo lịch nghỉ chính thức của Nhà nước bao gồm các dịp như Tết Nguyên Đán, Quốc Khánh, ngày Giải phóng miền Nam 30/4, Quốc tế Lao động 1/5 và các ngày nghỉ lễ khác theo thông báo cụ thể từ rạp.",
    },
    {
        question: "Chính sách giá vé cho các đối tượng khán giả như thế nào?",
        answer: "NCC có các chính sách giá ưu đãi dành cho các nhóm khán giả:\n- Học sinh, sinh viên (có thẻ HSSV).\n- Người cao tuổi (trên 60 tuổi).\n- Trẻ em (theo chiều cao hoặc độ tuổi quy định).\n- Thành viên U22 (đăng ký theo quy định của rạp).",
    }
];

const FAQItem = ({ question, answer }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className={`rounded-t-lg mb-4 bg-[#1a1f29] overflow-hidden ${isOpen ? 'rounded-b-lg' : ''}`}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex justify-between items-center py-2 px-4 text-left text-white font-medium hover:bg-[#252c38] transition-all cursor-pointer"
            >
                <span className="text-[14px]">{question}</span>
                <FaChevronDown size={12} className={`transition-transform duration-300 text-gray-400 ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            <div className={`grid transition-all duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="overflow-hidden">
                    <div className="px-6 py-4 text-gray-300 text-[15px] leading-relaxed whitespace-pre-line border-t border-gray-700">
                        {answer}
                    </div>
                </div>
            </div>
        </div>
    );
};

const FAQPage = () => {
    return (
        <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
            <HeaderClient />
            <main className="max-w-2xl mx-auto mt-4 md:mt-6 px-4 md:px-0 pb-10 flex-grow text-white">
                <div className="text-center mb-4 md:mb-6">
                    <h1 className="text-[20px] md:text-[24px] font-bold">
                        Hỏi đáp
                    </h1>
                </div>
                <div className="flex flex-col">
                    {faqData.map((item, index) => (
                        <FAQItem key={index} question={item.question} answer={item.answer} />
                    ))}
                </div>
            </main>
            <Footer />
        </div>
    );
};

export default FAQPage;