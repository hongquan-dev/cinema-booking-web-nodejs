import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, QrCode, Ticket, XCircle } from 'lucide-react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import QrScanner from '../../../components/user/checkin/QrScanner';
import checkinApi from '../../../services/checkinApi';
import { useSession } from '../../../auth/session';
import { checkinErrorMessage, formatDmy, formatHm, isCheckinToken, normalizeShortCode, parseCheckinPayload } from '../../../utils/checkin';

/**
 * Customer side of the counter check-in. Reached by scanning the QR code shown by the staff (with the phone's camera
 * app: /checkin?t=<token>, or with the scanner of this page) or by typing the 6-digit code.
 * The server checks in the order only if it belongs to the logged-in account.
 */
export default function CheckinPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const session = useSession();
    // opened from the QR code: /checkin?t=<token>
    const [urlToken] = useState(() => searchParams.get('t'));
    const urlTokenValid = isCheckinToken(urlToken);
    const [phase, setPhase] = useState(() => (urlToken ? (urlTokenValid ? 'submitting' : 'error') : 'scan')); // scan | submitting | success | error
    const [result, setResult] = useState(null);
    const [error, setError] = useState(() => (urlToken && !urlTokenValid ? 'Mã QR không hợp lệ. Hãy nhờ nhân viên tạo mã mới' : ''));
    const [code, setCode] = useState('');
    const [hint, setHint] = useState('');
    const submitting = useRef(false);

    // sends the code; state is only set after the request (also called from the mount effect)
    const send = useCallback(async (payload) => {
        if (submitting.current) return;
        submitting.current = true;
        try {
            const res = await checkinApi.scan(payload);
            setResult(res.checkin);
            setPhase('success');
        } catch (e) {
            setError(checkinErrorMessage(e));
            setPhase('error');
        } finally {
            submitting.current = false;
        }
    }, []);

    const submit = useCallback((payload) => {
        if (submitting.current) return;
        setPhase('submitting');
        setHint('');
        send(payload);
    }, [send]);

    // the token is removed from the address bar right away, then sent once
    useEffect(() => {
        if (!urlToken) return;
        setSearchParams({}, { replace: true });
        // send only sets state after its request resolves (no synchronous cascading render)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (urlTokenValid) send({ token: urlToken });
    }, [urlToken, urlTokenValid, setSearchParams, send]);

    const handleScan = useCallback((text) => {
        const payload = parseCheckinPayload(text);
        if (payload) submit(payload);
        else setHint('Đây không phải mã check-in của rạp. Hãy quét mã QR trên màn hình của nhân viên');
    }, [submit]);

    const handleCodeSubmit = (e) => {
        e.preventDefault();
        const normalized = normalizeShortCode(code);
        if (!normalized) {
            setHint('Mã check-in gồm 6 chữ số');
            return;
        }
        submit({ code: normalized });
    };

    const restart = () => {
        setError('');
        setResult(null);
        setCode('');
        setPhase('scan');
    };

    const username = session.user?.username;

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col font-sans">
            <HeaderClient />

            <main className="max-w-md mx-auto w-full px-4 pt-6 pb-10 flex-grow">
                <h1 className="text-[20px] md:text-[24px] font-bold text-center mb-1 flex items-center justify-center gap-2">
                    <QrCode className="text-[#f34444]" /> Check-in tại quầy
                </h1>
                {username && (
                    <p className="text-center text-sm text-gray-400 mb-5">
                        Đang đăng nhập: <span className="text-white font-medium">{username}</span>
                    </p>
                )}

                {phase === 'scan' && (
                    <div className="space-y-5">
                        <p className="text-sm text-gray-300 text-center">
                            Đưa camera vào mã QR trên màn hình của nhân viên quầy vé.
                        </p>
                        <QrScanner onResult={handleScan} />
                        {hint && <p className="text-center text-sm text-yellow-400">{hint}</p>}

                        <form onSubmit={handleCodeSubmit} className="bg-[#0d141c] border border-gray-800 rounded-xl p-4">
                            <label htmlFor="checkin-code" className="block text-sm text-gray-400 mb-2">Hoặc nhập mã 6 số hiển thị dưới mã QR</label>
                            <div className="flex gap-2">
                                <input
                                    id="checkin-code"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={7}
                                    value={code}
                                    onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
                                    placeholder="000000"
                                    className="flex-1 min-w-0 bg-[#141d26] border border-gray-700 rounded-lg px-3 py-2 font-mono text-xl tracking-[0.3em] text-center focus:outline-none focus:border-[#f34444]"
                                />
                                <button type="submit" className="px-4 py-2 rounded-lg bg-[#f34444] hover:bg-[#d63a3a] font-semibold cursor-pointer">
                                    Check-in
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {phase === 'submitting' && (
                    <div className="flex flex-col items-center justify-center py-20 bg-[#0d141c] border border-gray-800 rounded-xl">
                        <Loader2 className="w-10 h-10 text-[#f34444] animate-spin mb-4" />
                        <p className="text-gray-400">Đang check-in...</p>
                    </div>
                )}

                {phase === 'success' && result && (
                    <div className="bg-[#0d141c] border border-green-500/30 rounded-xl p-6 text-center">
                        <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-3" />
                        <h2 className="text-xl font-bold mb-1">Check-in thành công!</h2>
                        <p className="text-sm text-gray-400 mb-5">Nhân viên đang in vé cho bạn, vui lòng nhận vé tại quầy.</p>
                        <div className="text-left bg-[#141d26] rounded-lg p-4 space-y-2 text-sm">
                            <div className="flex justify-between gap-3"><span className="text-gray-400">Phim</span><span className="font-semibold text-right">{result.movieName}</span></div>
                            <div className="flex justify-between gap-3"><span className="text-gray-400">Suất chiếu</span><span className="font-semibold">{formatHm(result.startTime)} - {formatHm(result.endTime)} · {formatDmy(result.startTime)}</span></div>
                            <div className="flex justify-between gap-3"><span className="text-gray-400">Rạp / Phòng</span><span className="font-semibold text-right">{result.cinemaName} · {result.roomName}</span></div>
                            <div className="flex justify-between gap-3"><span className="text-gray-400">Ghế</span><span className="font-semibold">{result.seats.join(', ')}</span></div>
                            <div className="flex justify-between gap-3"><span className="text-gray-400">Mã đơn</span><span className="font-mono">{result.orderCode}</span></div>
                        </div>
                        <button onClick={() => navigate('/my-tickets')} className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 cursor-pointer">
                            <Ticket className="w-4 h-4" /> Xem vé đã đặt
                        </button>
                    </div>
                )}

                {phase === 'error' && (
                    <div className="bg-[#0d141c] border border-red-500/30 rounded-xl p-6 text-center">
                        <XCircle className="w-16 h-16 text-red-500 mx-auto mb-3" />
                        <h2 className="text-xl font-bold mb-2">Check-in chưa thành công</h2>
                        <p className="text-sm text-gray-300 mb-5">{error}</p>
                        <button onClick={restart} className="px-5 py-2 rounded-lg bg-[#f34444] hover:bg-[#d63a3a] font-semibold cursor-pointer">
                            Quét lại
                        </button>
                    </div>
                )}
            </main>

            <Footer />
        </div>
    );
}
