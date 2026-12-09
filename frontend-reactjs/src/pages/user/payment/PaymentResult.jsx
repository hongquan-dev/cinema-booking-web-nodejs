import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import paymentApi from '../../../services/paymentApi';
import { Loader2, CheckCircle, XCircle, Clock } from 'lucide-react';

const MAX_POLLS = 10;
const POLL_INTERVAL_MS = 2000;

const PaymentResult = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState('');

    const responseCode = searchParams.get('vnp_ResponseCode');
    const txnRef = searchParams.get('vnp_TxnRef');

    useEffect(() => {
        let cancelled = false;
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

        const checkResult = async () => {
            // 1. If user cancels the payment
            if (responseCode === '24') {
                navigate('/showtimes');
                return;
            }

            if (!txnRef || !responseCode) {
                setStatus('FAILED');
                setLoading(false);
                return;
            }

            // 2. Ask the backend (read-only). The order is confirmed by VNPay's IPN, which may arrive
            //    after the browser redirect -> poll while the backend reports PENDING.
            try {
                for (let attempt = 0; attempt < MAX_POLLS && !cancelled; attempt++) {
                    const res = await paymentApi.verifyPayment(searchParams);
                    if (cancelled) return;
                    if (res?.status === 'SUCCESS') {
                        setStatus('SUCCESS');
                        return;
                    }
                    if (res?.status !== 'PENDING') {
                        setStatus('FAILED');
                        return;
                    }
                    await sleep(POLL_INTERVAL_MS);
                }
                if (!cancelled) setStatus('PENDING');
            } catch (error) {
                console.error("Error verifying payment:", error);
                if (!cancelled) setStatus('FAILED');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        checkResult();
        return () => {
            cancelled = true;
        };
    }, [searchParams, responseCode, txnRef, navigate]);

    return (
        <div className="flex flex-col min-h-screen bg-[#060b11] text-white">
            <HeaderClient />

            <main className="flex-grow flex items-center justify-center py-6 px-4">
                {loading ? (
                    <div className="flex flex-col items-center justify-center text-center py-8 px-4">
                        <Loader2 className="animate-spin text-red-500 mb-4" size={40} />
                        <h5 className="text-slate-800 font-medium mb-1 text-md">Đang đối soát kết quả</h5>
                        <p className="text-slate-500 text-md max-w-xs">
                            Hệ thống đang xử lý giao dịch. Vui lòng không đóng trình duyệt.
                        </p>
                    </div>
                ) : (
                    <div className="w-full max-w-md bg-[#1A1D23] rounded-2xl p-8 shadow-2xl border border-gray-800">
                        {status === 'SUCCESS' && (
                            <div className="text-center">
                                <div className="flex justify-center mb-6">
                                    <div className="bg-green-500/10 p-4 rounded-full">
                                        <CheckCircle className="w-8 h-8 md:w-12 md:h-12 text-green-500" />
                                    </div>
                                </div>
                                <h2 className="text-lg md:text-xl font-bold text-green-400 mb-2">Thanh Toán Thành Công!</h2>
                                <p className="text-gray-400 mb-6 text-sm md:text-md">Vé của bạn đã được đặt thành công. Chúc bạn xem phim vui vẻ!</p>
                                <button
                                    onClick={() => navigate('/my-tickets')}
                                    className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-3 rounded-lg transition-all active:scale-95 shadow-lg cursor-pointer"
                                >
                                    Xem các vé đã đặt
                                </button>
                            </div>
                        )}

                        {status === 'PENDING' && (
                            <div className="text-center">
                                <div className="flex justify-center mb-6">
                                    <div className="bg-yellow-500/10 p-4 rounded-full">
                                        <Clock className="w-8 h-8 md:w-12 md:h-12 text-yellow-500" />
                                    </div>
                                </div>
                                <h2 className="text-lg md:text-xl font-bold text-yellow-400 mb-2">Giao Dịch Đang Được Xử Lý</h2>
                                <p className="text-gray-400 mb-6 text-sm md:text-md">VNPay chưa gửi xác nhận cuối cùng. Vui lòng kiểm tra lại mục vé đã đặt sau ít phút.</p>
                                <button
                                    onClick={() => navigate('/my-tickets')}
                                    className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-3 rounded-lg transition-all active:scale-95 shadow-lg cursor-pointer"
                                >
                                    Xem các vé đã đặt
                                </button>
                            </div>
                        )}

                        {status === 'FAILED' && (
                            <div className="text-center">
                                <div className="flex justify-center mb-6">
                                    <div className="bg-red-500/10 p-4 rounded-full">
                                        <XCircle className="w-8 h-8 md:w-12 md:h-12 text-red-500" />
                                    </div>
                                </div>
                                <h2 className="text-lg md:text-xl font-bold text-red-400 mb-2">Thanh Toán Thất Bại</h2>
                                <p className="text-gray-400 mb-2 text-sm md:text-md">Có lỗi xảy ra hoặc giao dịch không hoàn tất thành công.</p>
                                <p className="text-gray-400 mb-6 text-sm">Nếu đơn vẫn còn thời gian thanh toán, bạn có thể thanh toán lại hoặc hủy đơn trong mục Lịch sử đặt vé.</p>
                                <div className="flex flex-col gap-2">
                                    <button
                                        onClick={() => navigate('/my-tickets')}
                                        className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-3 rounded-lg transition-all active:scale-95 shadow-lg cursor-pointer"
                                    >
                                        Xem lịch sử đặt vé
                                    </button>
                                    <button
                                        onClick={() => navigate('/homepage')}
                                        className="w-full bg-gray-800 hover:bg-gray-700 text-white font-semibold py-2 px-3 rounded-lg transition-all active:scale-95 cursor-pointer"
                                    >
                                        Quay lại trang chủ
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </main>

            <Footer />
        </div>
    );
};

export default PaymentResult;