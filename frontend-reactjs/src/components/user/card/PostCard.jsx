import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';

const PostCard = ({ post, onClick }) => {
    const navigate = useNavigate();

    const formatDate = (dateString) => {
        if (!dateString) return "";
        try {
            return format(new Date(dateString), 'dd/MM/yyyy');
        } catch (error) {
            console.error("Invalid date format", error);
            return "";
        }
    };

    return (
        <div
            onClick={onClick}
            className="group cursor-pointer bg-[#1a1d23] rounded-md overflow-hidden border border-gray-800 transition-all duration-300 hover:border-gray-600 flex flex-col h-full shadow-lg"
        >
            {/* Thumbnail Image Container */}
            <div className="relative aspect-[18/10] md:aspect-[15/10] overflow-hidden bg-gray-900">
                <img
                    src={post.thumbnailUrl}
                    alt={post.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
            </div>

            {/* Content Section */}
            <div className="px-4 py-5 flex flex-col flex-1 bg-[#121418]">
                {/* Published Date */}
                <div className="text-gray-400 text-sm mb-3 tracking-wide">
                    {formatDate(post.createdAt)}
                </div>

                {/* Post Title - UpperCase and Line Clamp for UI consistency */}
                <h3 className="text-white font-bold text-[16px] leading-tight uppercase line-clamp-3">
                    {post.title}
                </h3>
            </div>
        </div>
    );
};

export default PostCard;