import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { CameraOff, Loader2 } from 'lucide-react';

// decode at most this many frames per second (enough for a QR code held in front of the camera, light on CPU)
const SCAN_INTERVAL_MS = 150;
// frames are scaled down to this width before decoding
const DECODE_WIDTH = 480;

/**
 * Rear camera preview that reads QR codes (jsQR on canvas frames, works on iOS Safari which has no BarcodeDetector).
 * Calls onResult(text) once per distinct code; the parent decides whether the text is acceptable.
 * The camera needs HTTPS (or localhost) and Permissions-Policy camera=(self).
 */
export default function QrScanner({ onResult, paused = false }) {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const lastText = useRef('');
    const onResultRef = useRef(onResult);
    const pausedRef = useRef(paused);
    const [state, setState] = useState('starting'); // starting | scanning | denied | unavailable

    useEffect(() => {
        onResultRef.current = onResult;
        pausedRef.current = paused;
    }, [onResult, paused]);

    useEffect(() => {
        let stream = null;
        let timer = null;
        let cancelled = false;

        const tick = () => {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (!pausedRef.current && video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
                const scale = Math.min(1, DECODE_WIDTH / video.videoWidth);
                const w = Math.round(video.videoWidth * scale);
                const h = Math.round(video.videoHeight * scale);
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                ctx.drawImage(video, 0, 0, w, h);
                const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
                if (code?.data && code.data !== lastText.current) {
                    lastText.current = code.data;
                    onResultRef.current?.(code.data);
                }
            }
            timer = setTimeout(tick, SCAN_INTERVAL_MS);
        };

        const start = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setState('unavailable');
                return;
            }
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                const video = videoRef.current;
                video.srcObject = stream;
                await video.play();
                setState('scanning');
                tick();
            } catch (e) {
                if (cancelled) return;
                setState(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'unavailable');
            }
        };
        start();

        return () => {
            cancelled = true;
            clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, []);

    // allow the same code to be read again after the parent un-pauses (e.g. after an error)
    useEffect(() => {
        if (!paused) lastText.current = '';
    }, [paused]);

    return (
        <div className="relative w-full aspect-square max-w-sm mx-auto overflow-hidden rounded-2xl bg-black border border-gray-700">
            <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
            <canvas ref={canvasRef} className="hidden" />
            {state === 'scanning' && (
                <div className="pointer-events-none absolute inset-[15%] border-2 border-white/80 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            )}
            {state === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-300 text-sm">
                    <Loader2 className="animate-spin mb-2" /> Đang mở camera...
                </div>
            )}
            {(state === 'denied' || state === 'unavailable') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-gray-300 text-sm p-6">
                    <CameraOff className="mb-3" size={32} />
                    {state === 'denied'
                        ? 'Bạn chưa cho phép trang web dùng camera. Hãy bật quyền camera trong trình duyệt, hoặc nhập mã 6 số bên dưới.'
                        : 'Không mở được camera trên thiết bị này. Hãy dùng ứng dụng camera của điện thoại để quét mã, hoặc nhập mã 6 số bên dưới.'}
                </div>
            )}
        </div>
    );
}
