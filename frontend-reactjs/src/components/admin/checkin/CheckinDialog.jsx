import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { AlertTriangle, CheckCircle2, Loader2, Printer, QrCode, RefreshCw, UserCheck, X } from 'lucide-react';
import checkinApi from '../../../services/checkinApi';
import { buildCheckinUrl, checkinErrorMessage, formatDmy, formatHm } from '../../../utils/checkin';
import useNow from '../../../hooks/useNow';

const POLL_INTERVAL_MS = 1500;
// a new QR code is created automatically when one expires, at most this many times in a row
const MAX_AUTO_RENEW = 5;

function qrDataUrl(text) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createDataURL(8, 2);
}

/**
 * Counter check-in of one order: shows a QR code (+ 6-digit code) that the customer scans while logged in on their
 * own phone, polls the session until the customer is checked in, then offers to print the tickets.
 * Manual check-in is the fallback when the customer cannot log in (staff checks an ID first).
 */
export default function CheckinDialog({ orderCode, customerLabel, onClose, onCheckedIn, onPrint, confirm }) {
    const [phase, setPhase] = useState('loading'); // loading | waiting | expired | success | error
    const [session, setSession] = useState(null); // { sessionId, token, shortCode, expiresAtMs }
    const [wrongUser, setWrongUser] = useState(null); // { attempts, username }
    const [summary, setSummary] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const renewCount = useRef(0);
    const liveSessionId = useRef(null);
    const now = useNow(500);

    // state is only set after the request (also called from the mount effect)
    const requestSession = useCallback(async () => {
        try {
            const res = await checkinApi.createSession(orderCode);
            const s = res.session;
            liveSessionId.current = s.sessionId;
            // countdown on the client clock (no dependency on the server's time zone / clock skew)
            setSession({ sessionId: s.sessionId, token: s.token, shortCode: s.shortCode, expiresAtMs: Date.now() + s.ttlSeconds * 1000 });
            setWrongUser(null);
            setError('');
            setPhase('waiting');
        } catch (e) {
            liveSessionId.current = null;
            setError(checkinErrorMessage(e, 'Không thể tạo mã check-in'));
            setPhase('error');
        }
    }, [orderCode]);

    const createSession = useCallback(() => {
        setPhase('loading');
        requestSession();
    }, [requestSession]);

    const succeed = useCallback((checkin) => {
        liveSessionId.current = null;
        setSummary(checkin);
        setPhase('success');
        onCheckedIn?.(checkin);
    }, [onCheckedIn]);

    const renewOrStop = useCallback(() => {
        if (renewCount.current < MAX_AUTO_RENEW) {
            renewCount.current += 1;
            createSession();
        } else {
            liveSessionId.current = null;
            setPhase('expired');
        }
    }, [createSession]);

    // first QR code (phase starts as 'loading')
    useEffect(() => {
        // requestSession only sets state after its request resolves (no synchronous cascading render)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        requestSession();
    }, [requestSession]);

    // close the live session when the dialog goes away
    useEffect(() => () => {
        if (liveSessionId.current) checkinApi.cancelSession(liveSessionId.current).catch(() => {});
    }, []);

    // poll the session while the QR code is shown
    useEffect(() => {
        if (phase !== 'waiting' || !session) return undefined;
        let stopped = false;
        let timer;
        const poll = async () => {
            try {
                const res = await checkinApi.getSession(session.sessionId);
                if (stopped) return;
                const s = res.session;
                if (s.status === 'SUCCESS' && s.checkin) return succeed(s.checkin);
                if (s.status === 'EXPIRED' || s.status === 'CANCELLED') return renewOrStop();
                if (s.wrongUserAttempts > 0) setWrongUser({ attempts: s.wrongUserAttempts, username: s.lastWrongUsername });
            } catch {
                // transient network error: keep polling
            }
            if (!stopped) timer = setTimeout(poll, POLL_INTERVAL_MS);
        };
        timer = setTimeout(poll, POLL_INTERVAL_MS);
        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    }, [phase, session, succeed, renewOrStop]);

    const qrSrc = useMemo(() => (session ? qrDataUrl(buildCheckinUrl(session.token)) : null), [session]);
    const secondsLeft = session ? Math.max(0, Math.ceil((session.expiresAtMs - now) / 1000)) : 0;

    const handleManual = async () => {
        const ok = await confirm(
            'Check-in thủ công',
            `Chỉ dùng khi khách không đăng nhập được và bạn đã kiểm tra giấy tờ, thông tin đặt vé của khách. Check-in đơn ${orderCode}?`,
            'warning',
        );
        if (!ok) return;
        setBusy(true);
        try {
            const res = await checkinApi.manualCheckin(orderCode);
            if (liveSessionId.current) checkinApi.cancelSession(liveSessionId.current).catch(() => {});
            succeed(res.checkin);
        } catch (e) {
            setError(checkinErrorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const handleRetry = () => {
        renewCount.current = 0;
        createSession();
    };

    return (
        <div className="fixed inset-0 z-1000 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true" aria-labelledby="checkin-dialog-title">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md max-h-[95dvh] overflow-y-auto">
                <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
                    <h2 id="checkin-dialog-title" className="flex items-center gap-2 text-base font-semibold text-gray-800">
                        <QrCode size={18} className="text-blue-500" /> Check-in đơn #{orderCode}
                    </h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100 cursor-pointer" aria-label="Đóng">
                        <X size={18} />
                    </button>
                </div>

                <div className="px-5 py-5">
                    {phase === 'loading' && (
                        <div className="flex flex-col items-center py-16 text-gray-500">
                            <Loader2 className="animate-spin mb-3" size={32} />
                            Đang tạo mã check-in...
                        </div>
                    )}

                    {phase === 'waiting' && session && (
                        <div className="flex flex-col items-center text-center">
                            <p className="text-sm text-gray-600 mb-3">
                                Mời khách{customerLabel ? <> <b>{customerLabel}</b></> : ''} đăng nhập trên điện thoại và quét mã bên dưới
                                (bằng camera điện thoại hoặc nút <b>Check-in tại quầy</b> trên web).
                            </p>
                            {/* image-rendering keeps the modules sharp when scaled */}
                            <img src={qrSrc} alt="Mã QR check-in" className="w-64 h-64 border border-gray-200 rounded-lg [image-rendering:pixelated]" />
                            <p className="mt-3 text-xs text-gray-500">Hoặc nhập mã trên web</p>
                            <p className="font-mono text-3xl font-bold tracking-[0.3em] text-gray-900">{session.shortCode}</p>
                            <p className={`mt-2 text-sm font-medium ${secondsLeft <= 15 ? 'text-red-500' : 'text-gray-500'}`}>
                                Mã hết hạn sau {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                                <span className="text-gray-400 font-normal"> · tự tạo mã mới khi hết hạn</span>
                            </p>
                            <div className="mt-3 flex items-center gap-2 text-sm text-blue-600">
                                <Loader2 className="animate-spin" size={16} /> Đang chờ khách quét mã...
                            </div>
                            {wrongUser && (
                                <div className="mt-4 w-full flex gap-2 text-left text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-md p-3">
                                    <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                                    <span>
                                        Tài khoản <b>{wrongUser.username || 'khác'}</b> vừa quét nhưng <b>không phải chủ đơn hàng</b>
                                        {wrongUser.attempts > 1 ? ` (${wrongUser.attempts} lần)` : ''}. Hãy hướng dẫn khách đăng nhập đúng tài khoản đã đặt vé.
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {phase === 'expired' && (
                        <div className="flex flex-col items-center text-center py-10">
                            <p className="text-gray-600 mb-4">Mã check-in đã hết hạn.</p>
                            <button onClick={handleRetry} className="flex items-center gap-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm font-medium cursor-pointer">
                                <RefreshCw size={16} /> Tạo mã mới
                            </button>
                        </div>
                    )}

                    {phase === 'error' && (
                        <div className="flex flex-col items-center text-center py-10">
                            <AlertTriangle className="text-red-500 mb-3" size={32} />
                            <p className="text-gray-700 mb-4">{error}</p>
                            <button onClick={handleRetry} className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-md text-sm font-medium cursor-pointer">
                                <RefreshCw size={16} /> Thử lại
                            </button>
                        </div>
                    )}

                    {phase === 'success' && summary && (
                        <div className="flex flex-col items-center text-center">
                            <CheckCircle2 className="text-green-500 mb-2" size={56} />
                            <p className="text-lg font-semibold text-gray-900">
                                {summary.customerName || summary.customerUsername} đã check-in
                            </p>
                            <p className="text-sm text-gray-500">
                                Tài khoản <b>{summary.customerUsername}</b> · lúc {formatHm(summary.checkedInAt)}
                                {summary.method === 'MANUAL' ? ' · check-in thủ công' : ''}
                            </p>
                            <div className="mt-4 w-full text-sm text-left bg-gray-50 border border-gray-100 rounded-md p-3 space-y-1">
                                <div><span className="text-gray-500">Phim:</span> <b>{summary.movieName}</b></div>
                                <div><span className="text-gray-500">Suất:</span> {formatHm(summary.startTime)} {formatDmy(summary.startTime)} · {summary.roomName}</div>
                                <div><span className="text-gray-500">Ghế:</span> <b>{summary.seats.join(', ')}</b> ({summary.seats.length} vé)</div>
                            </div>
                        </div>
                    )}

                    {error && phase === 'waiting' && <p className="mt-3 text-sm text-red-600 text-center">{error}</p>}
                </div>

                <div className="flex flex-wrap justify-end gap-2 px-5 py-3 border-t border-gray-100 bg-gray-50 rounded-b-xl">
                    {(phase === 'waiting' || phase === 'expired') && (
                        <button onClick={handleManual} disabled={busy} className="mr-auto flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-100 cursor-pointer disabled:opacity-50">
                            <UserCheck size={16} /> Check-in thủ công
                        </button>
                    )}
                    {phase === 'success' && onPrint && (
                        <button onClick={() => onPrint(orderCode)} className="flex items-center gap-1.5 px-4 py-1.5 text-sm text-white bg-blue-500 hover:bg-blue-600 rounded-md font-medium cursor-pointer">
                            <Printer size={16} /> In vé
                        </button>
                    )}
                    <button onClick={onClose} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-100 cursor-pointer">
                        Đóng
                    </button>
                </div>
            </div>
        </div>
    );
}
