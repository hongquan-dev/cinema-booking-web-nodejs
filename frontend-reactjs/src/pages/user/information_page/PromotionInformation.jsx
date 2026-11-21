import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import postApi from '../../../services/postApi';
import { format } from 'date-fns';

const PromotionInformation = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [post, setPost] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchPostDetail = async () => {
        setLoading(true);
        try {
            const response = await postApi.getById(id);
            setPost(response.data);
        } catch (error) {
            console.error("Error fetching post:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPostDetail();
        window.scrollTo(0, 0);
    }, [id]);

    if (loading) return (
        <div className="min-h-screen bg-[#060b11] flex items-center justify-center">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-blue-500"></div>
        </div>
    );

    if (!post) {
        return (
            <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
                <HeaderClient />

                <main className="max-w-7xl mx-auto mt-6 px-2 pb-6 flex-grow text-white">
                    <div className="flex flex-col items-center justify-center text-center max-w-2xl w-full mt-10 mb-10">
                        <h2 className="text-xl md:text-2xl font-semibold text-gray-300 mb-3">
                            Chi tiết khuyến mãi
                        </h2>

                        <p className="text-gray-500 max-w-sm leading-relaxed mb-8">
                            Hiện chưa có khuyến mãi nào. Vui lòng quay lại sau!
                        </p>

                        <button
                            onClick={() => navigate("/homepage")}
                            className="px-8 py-3 bg-transparent border border-gray-700 cursor-pointer hover:border-[#e51932] hover:text-[#e51932] rounded-full transition-all duration-300 text-sm font-medium tracking-wider"
                        >
                            Quay lại trang chủ
                        </button>
                    </div>
                </main>

                <Footer />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#060b11] flex flex-col">
            <HeaderClient />

            <main className="max-w-5xl mx-auto mt-10 px-6 pb-10 flex-grow text-white w-full">
                {/* 1. Title - Large and Bold */}
                <h1 className="text-xl md:text-2xl font-extrabold mb-2 leading-tight">
                    {post.title}
                </h1>

                {/* Metadata: Category and Date */}
                <div className="flex items-center gap-4 mb-5 text-sm text-gray-400">
                    <span className="text-blue-500 font-semibold uppercase tracking-wider">
                        Khuyến mãi
                    </span>
                    <span className="w-1 h-1 bg-gray-600 rounded-full"></span>
                    <span>{format(new Date(post.createdAt), 'dd/MM/yyyy')}</span>
                </div>

                {/* 2. Short Description - Bold and slightly larger */}
                {post.description && (
                    <p className="text-[18px] font-semibold text-gray-200 mb-3 leading-relaxed">
                        {post.description}
                    </p>
                )}

                {/* 3. Main Image */}
                <div className="mb-8 w-full overflow-hidden rounded-sm shadow-lg border border-gray-800">
                    <img
                        src={post.thumbnailUrl}
                        alt="Thumbnail"
                        className="w-full h-auto object-cover"
                    />
                </div>

                {/* 4. Main Content - Plain Text with line breaks preservation */}
                <div className="text-gray-300 text-[16px] leading-[1.8] whitespace-pre-line">
                    {post.content.replace(/\\n/g, '\n')}
                </div>

                {/* Navigation Back */}
                <div className="mt-10 border-t border-gray-800 pt-3">
                    <button
                        onClick={() => navigate(-1)}
                        className="text-gray-500 hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
                    >
                        ← Quay lại
                    </button>
                </div>
            </main>

            <Footer />
        </div>
    );
};

export default PromotionInformation;
