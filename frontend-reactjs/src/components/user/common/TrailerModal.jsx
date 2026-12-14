import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { IoClose, IoFilmOutline } from 'react-icons/io5';
import { getYouTubeId, youTubeEmbedUrl, youTubeThumbnailUrl } from '../../../utils/youtube';

// Plays a movie's YouTube trailer. Fast start:
// - the iframe is mounted as soon as the modal opens (no extra "play" click) with autoplay, on the
//   privacy-enhanced youtube-nocookie domain; TrailerButton already preconnected to it on hover/focus;
// - until the player has loaded, the (preloaded) thumbnail fills the fixed 16:9 frame, so there is no
//   black box and no layout jump; the player then fades in over it;
// - closing unmounts the iframe, which stops the video and frees its memory.
// z-[10050]: above the site header (z-[1001]) and the chatbot (up to z-[10000]).
const TrailerModal = ({ movieName, trailerUrl, onClose }) => {
    const videoId = getYouTubeId(trailerUrl);
    const [isAnimate, setIsAnimate] = useState(false);
    const [isPlayerReady, setIsPlayerReady] = useState(false);

    useEffect(() => {
        const frame = requestAnimationFrame(() => setIsAnimate(true));
        return () => cancelAnimationFrame(frame);
    }, []);

    const handleClose = useCallback(() => {
        setIsAnimate(false);
        setTimeout(onClose, 200);
    }, [onClose]);

    // Esc closes; the page behind does not scroll while the modal is open
    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape') handleClose();
        };
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [handleClose]);

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget) handleClose();
    };

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label={`Trailer ${movieName || ''}`.trim()}
            className={`fixed inset-0 z-[10050] flex items-center justify-center bg-black/90 p-3 md:p-8 transition-opacity duration-200 ease-out ${isAnimate ? 'opacity-100' : 'opacity-0'}`}
            onClick={handleBackdropClick}
        >
            <div
                className={`relative w-full ${videoId ? 'max-w-5xl' : 'max-w-md'} transition-transform duration-200 ease-out ${isAnimate ? 'scale-100' : 'scale-95'}`}
            >
                {/* Header */}
                <div className="flex items-center justify-between gap-4 mb-3">
                    <h2 className="text-[16px] md:text-[18px] font-semibold text-white truncate">
                        Trailer{movieName ? `: ${movieName}` : ''}
                    </h2>
                    <button
                        onClick={handleClose}
                        aria-label="Đóng trailer"
                        className="shrink-0 rounded-lg border-2 border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800 transition-colors cursor-pointer"
                    >
                        <IoClose className="size-6" />
                    </button>
                </div>

                {videoId ? (
                    <>
                        <div className="relative w-full aspect-video overflow-hidden rounded-lg bg-black shadow-2xl">
                            {/* Placeholder shown until the player is ready */}
                            <img
                                src={youTubeThumbnailUrl(videoId)}
                                alt=""
                                fetchPriority="high"
                                decoding="async"
                                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${isPlayerReady ? 'opacity-0' : 'opacity-100'}`}
                            />
                            {!isPlayerReady && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                                    <div className="size-12 rounded-full border-4 border-white/30 border-t-white animate-spin" />
                                </div>
                            )}
                            <iframe
                                src={youTubeEmbedUrl(videoId)}
                                title={`Trailer ${movieName || ''}`.trim()}
                                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                                allowFullScreen
                                referrerPolicy="strict-origin-when-cross-origin"
                                onLoad={() => setIsPlayerReady(true)}
                                className={`absolute inset-0 h-full w-full border-0 transition-opacity duration-300 ${isPlayerReady ? 'opacity-100' : 'opacity-0'}`}
                            />
                        </div>
                        <div className="mt-2 text-right">
                            <a
                                href={`https://www.youtube.com/watch?v=${videoId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[13px] text-gray-400 underline underline-offset-3 hover:text-white"
                            >
                                Không xem được? Mở trên YouTube
                            </a>
                        </div>
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-gray-800 bg-[#020817] px-6 py-12 text-center">
                        <IoFilmOutline className="size-12 text-gray-500" />
                        <p className="text-[15px] md:text-[16px] text-gray-200">Phim này hiện chưa có trailer.</p>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};

export default TrailerModal;
