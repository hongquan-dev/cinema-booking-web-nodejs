import HeaderClient from '../../components/user/navigation/HeaderClient';
import Footer from '../../components/user/navigation/Footer';
import TicketPrice_2D from '../../assets/ticket_price_img/2D.png'
import TicketPrice_3D from '../../assets/ticket_price_img/3D.png'

const TicketPricePage = () => {
    return (
        <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
            <HeaderClient />

            <main className="max-w-7xl mx-auto mt-4 md:mt-6 px-6 pb-6 flex-grow text-white">
                <div className="text-center mb-2 md:mb-4">
                    <h1 className="text-[20px] md:text-[24px] font-bold">
                        Giá vé
                    </h1>
                    <p className='text-[14px] md:text-[16px]'>(Áp dụng từ ngày 01/01/2026)</p>
                </div>

                <div className="flex justify-center mb-6">
                    <img
                        src={TicketPrice_2D}
                        alt="Bảng giá vé Cinema 2D"
                        className="w-full h-auto rounded shadow-lg object-contain"
                    />
                </div>

                <p className='text-[14px] md:text-[16px] font-bold'>* Đối với phim có thời lượng từ 150 phút trở lên: phụ thu 10.000 VNĐ / vé</p>

                <div className="flex justify-center mb-6">
                    <img
                        src={TicketPrice_3D}
                        alt="Bảng giá vé Cinema 3D"
                        className="w-full h-auto rounded shadow-lg object-contain"
                    />
                </div>

                <div className="space-y-8 md:px-10 mb-6">
                    <section>
                        <h3 className="text-[16px] md:text-lg font-bold text-white mb-3">
                            GIÁ VÉ ĐỐI VỚI CÁC ĐỐI TƯỢNG KHÁN GIẢ ƯU TIÊN
                        </h3>
                        <p className="italic text-gray-400 mb-3">(Chỉ áp dụng khi sử dụng dịch vụ trực tiếp tại rạp)</p>
                        <ul className="list-disc pl-5 space-y-2">
                            <li><span className="font-bold">Giảm 20%:</span> Trẻ em (dưới 16 tuổi), người cao tuổi (từ 60 tuổi trở lên), người có công với cách mạng, người có hoàn cảnh khó khăn.</li>
                            <li><span className="font-bold">Giảm 50%:</span> Người khuyết tật nặng.</li>
                            <li><span className="font-bold">Giảm 100%:</span> Người khuyết tật đặc biệt nặng, trẻ em dưới 0.7m đi kèm người lớn.</li>
                        </ul>
                        <div className="mt-4 p-4 bg-[#060b11] rounded-lg border border-gray-800 text-[14px]">
                            <p className="font-bold text-gray-300 mb-1">Điều kiện:</p>
                            <p>- Chỉ áp dụng khi mua vé tại quầy (không áp dụng online).</p>
                            <p>- Xuất trình CCCD, Giấy xác nhận khuyết tật, hộ nghèo hoặc giấy tờ chứng minh tương đương.</p>
                        </div>
                    </section>

                    <section>
                        <h3 className="text-[16px] md:text-lg font-bold text-white mb-3">
                            ƯU ĐÃI THÀNH VIÊN U22 (TỪ 22 TUỔI TRỞ XUỐNG)
                        </h3>
                        <p className="mb-2">
                            Đồng giá <span className="font-bold text-lg">55.000đ</span> / vé 2D cho tất cả suất chiếu từ <span className="font-bold">Thứ 2 đến Thứ 6</span>.
                        </p>
                        <ul className="text-sm text-gray-400 list-disc pl-5">
                            <li>Chỉ áp dụng mua trực tiếp tại quầy, không áp dụng ghế đôi.</li>
                            <li>Mỗi thẻ được mua 1 vé/ngày. Vui lòng xuất trình thẻ U22 khi mua vé.</li>
                        </ul>
                    </section>

                    <section className="grid md:grid-cols-2 gap-6">
                        <div>
                            <h3 className="font-bold text-white mb-2">PHÂN LOẠI ĐỘ TUỔI</h3>
                            <p className="text-sm">Tuân thủ nghiêm túc phân loại: <span className="font-bold">P, K, T13, T16, T18, C</span>.</p>
                            <p className="text-[12px] text-gray-500 mt-1 italic">(Vi phạm xử phạt theo Nghị định 128/2022/NĐ-CP)</p>
                        </div>
                        <div>
                            <h3 className="font-bold text-white mb-2">QUY ĐỊNH SUẤT CHIẾU MUỘN</h3>
                            <p className="text-sm">- Sau 22h00: Không bán vé cho trẻ em dưới 13 tuổi.</p>
                            <p className="text-sm">- Sau 23h00: Không bán vé cho trẻ em dưới 16 tuổi.</p>
                        </div>
                    </section>

                    <section>
                        <h3 className="text-[16px] md:text-lg font-bold text-white mb-3">
                            ÁP DỤNG GIÁ VÉ NGÀY LỄ, TẾT
                        </h3>
                        <div className="flex flex-wrap gap-2 text-sm">
                            {["Tết Nguyên Đán", "Tết Dương Lịch", "Giỗ Tổ 10/3 AL", "30/4 - 1/5", "2/9", "14/2", "8/3", "24/12", "Các ngày nghỉ bù"].map(tag => (
                                <span key={tag} className="px-3 py-1 bg-gray-800 rounded-full border border-gray-700">{tag}</span>
                            ))}
                        </div>
                        <p className="text-sm mt-4 italic font-medium">
                            * Không áp dụng các chế độ ưu đãi/khuyến mại vào các ngày: 20/10, 20/11, Halloween 31/10 và các suất chiếu sớm.
                        </p>
                    </section>

                    <section className="pt-6 border-t border-gray-800 grid md:grid-cols-2 gap-4">
                        <div className="p-4 bg-[#0d121a] rounded-lg">
                            <p className="text-sm text-gray-400">Mua vé tập thể, hợp đồng:</p>
                            <p className="font-bold text-white">Phòng Chiếu phim - 0865205608</p>
                        </div>
                        <div className="p-4 bg-[#0d121a] rounded-lg">
                            <p className="text-sm text-gray-400">Thuê phòng hội nghị, quảng cáo:</p>
                            <p className="font-bold text-white">Phòng Dịch vụ - 0865205608</p>
                        </div>
                    </section>

                    <div className="mt-8 bg-[#0d121a] p-5 rounded-xl">
                        <h4 className="font-bold mb-2 uppercase tracking-tight text-center">
                            Lưu ý quan trọng khi mua vé Online
                        </h4>
                        <p className="text-sm text-center text-gray-300">
                            Trung tâm <span className="font-bold text-white underline">KHÔNG CHẤP NHẬN HOÀN TIỀN HOẶC ĐỔI VÉ</span> đối với các giao dịch online thành công hoặc vé mua sai quy định. Quý khách vui lòng kiểm tra kỹ suất chiếu và độ tuổi trước khi thanh toán.
                        </p>
                    </div>

                </div>
            </main>

            <Footer />
        </div>
    );
};

export default TicketPricePage;