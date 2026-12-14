import { useState } from 'react';
import { IoPlayCircleOutline } from 'react-icons/io5';
import TrailerModal from './TrailerModal';
import { getYouTubeId, warmUpYouTube } from '../../../utils/youtube';

// "Xem trailer" next to "Chi tiết nội dung". Hover / focus / touch warms up the YouTube connections and the
// thumbnail, so by the time the click lands the player starts loading on open sockets.
const TrailerButton = ({ movie }) => {
    const [isOpen, setIsOpen] = useState(false);
    const videoId = getYouTubeId(movie?.trailerUrl);
    const warmUp = () => {
        if (videoId) warmUpYouTube(videoId);
    };

    return (
        <>
            <button
                type="button"
                className="inline-flex items-center gap-1 underline underline-offset-3 cursor-pointer"
                onPointerEnter={warmUp}
                onFocus={warmUp}
                onTouchStart={warmUp}
                onClick={() => setIsOpen(true)}
            >
                <IoPlayCircleOutline className="size-[18px]" />
                Xem trailer
            </button>
            {isOpen && (
                <TrailerModal
                    movieName={movie?.movieName}
                    trailerUrl={movie?.trailerUrl}
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
};

export default TrailerButton;
