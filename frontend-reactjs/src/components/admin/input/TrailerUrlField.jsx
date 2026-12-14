import TextField from './TextField';
import { getYouTubeId, youTubeThumbnailUrl } from '../../../utils/youtube';

/** Optional YouTube trailer link of a movie, with a check of the link and a thumbnail preview. */
const TrailerUrlField = ({ value, onChange }) => {
    const trimmed = (value || '').trim();
    const videoId = getYouTubeId(trimmed);

    return (
        <div>
            <TextField
                title={"Link trailer YouTube"}
                placeholder={"VD: https://www.youtube.com/watch?v=... hoặc https://youtu.be/..."}
                required={false}
                value={value || ''}
                onChange={onChange}
            />
            {!trimmed && (
                <p className="text-[11px] text-gray-400 mt-1 ml-1 italic">Để trống nếu phim chưa có trailer: người xem sẽ thấy "Phim này hiện chưa có trailer"</p>
            )}
            {trimmed && !videoId && (
                <p className="text-[12px] text-red-500 mt-1 ml-1">Link không hợp lệ: chỉ nhận link video YouTube</p>
            )}
            {videoId && (
                <div className="flex items-center gap-3 mt-2">
                    <img
                        src={youTubeThumbnailUrl(videoId)}
                        alt="Ảnh trailer"
                        loading="lazy"
                        className="h-16 aspect-video object-cover rounded-md border border-gray-200"
                    />
                    <div className="text-[12px] text-gray-600">
                        <p className="text-green-600 font-medium">Đã nhận diện video YouTube</p>
                        <a
                            href={`https://www.youtube.com/watch?v=${videoId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-600 underline"
                        >
                            Xem thử trên YouTube
                        </a>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TrailerUrlField;
