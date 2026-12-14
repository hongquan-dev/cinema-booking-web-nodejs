import { useEffect, useRef, useState } from 'react';
import { ImageOff, X } from 'lucide-react';

/**
 * Picture of a chat message. It is private: an <img src> cannot send the access token, so the file is loaded with
 * `load` (an authenticated request) and shown from memory. The thumbnail has a fixed size, so the list does not jump
 * when it arrives; a click shows the whole picture.
 * @param load stable function: (messageId) => Promise<Blob>
 */
export default function SupportImage({ messageId, load }) {
    const [url, setUrl] = useState(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const dialogRef = useRef(null);

    useEffect(() => {
        let active = true;
        let objectUrl = null;
        load(messageId).then(
            (blob) => {
                if (!active) return;
                objectUrl = URL.createObjectURL(blob);
                setUrl(objectUrl);
                setFailed(false);
            },
            () => active && setFailed(true),
        );
        return () => {
            active = false;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [messageId, load, attempt]);

    if (!url) {
        return (
            <div className={`w-52 h-52 max-w-full rounded-2xl bg-gray-500/20 flex items-center justify-center ${failed ? '' : 'animate-pulse'}`}>
                {failed && (
                    <button type="button" onClick={() => setAttempt((n) => n + 1)} className="flex flex-col items-center gap-2 text-xs text-gray-400 cursor-pointer">
                        <ImageOff size={24} />
                        Không tải được ảnh. Thử lại
                    </button>
                )}
            </div>
        );
    }

    const close = () => dialogRef.current?.close();
    return (
        <>
            <button type="button" onClick={() => dialogRef.current?.showModal()} aria-label="Xem ảnh lớn" className="block max-w-full cursor-zoom-in">
                <img src={url} alt="Ảnh trong cuộc trò chuyện" onError={() => { setUrl(null); setFailed(true); }} className="w-52 h-52 max-w-full object-cover rounded-2xl" />
            </button>
            {/* <dialog>: drawn above everything, closed by Escape, and still inside the chat box for its "click outside" check */}
            <dialog
                ref={dialogRef}
                onClick={close}
                aria-label="Ảnh phóng to"
                className="fixed inset-0 m-auto w-screen h-dvh max-w-none max-h-none p-4 bg-transparent backdrop:bg-black/85 cursor-zoom-out"
            >
                <div className="w-full h-full flex items-center justify-center">
                    <img src={url} alt="Ảnh trong cuộc trò chuyện" className="max-w-full max-h-full object-contain" />
                </div>
                <button type="button" onClick={close} aria-label="Đóng ảnh" className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer">
                    <X size={24} />
                </button>
            </dialog>
        </>
    );
}
