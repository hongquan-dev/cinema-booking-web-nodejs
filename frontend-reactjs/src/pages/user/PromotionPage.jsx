import { useState, useEffect } from 'react';
import HeaderClient from '../../components/user/navigation/HeaderClient';
import Footer from '../../components/user/navigation/Footer';
import PostCard from '../../components/user/card/PostCard';
import Pagination from '../../components/user/navigation/Pagination';
import postApi from '../../services/postApi';
import { useNavigate } from 'react-router-dom';

const PromotionPage = () => {
    // Current page state
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const pageSize = 8;
    const navigate = useNavigate();

    const fetchPosts = async () => {
        setLoading(true);
        try {
            const response = await postApi.getAll(currentPage, pageSize, "", "PUBLISHED", "PROMOTION");

            setPosts(response.posts || []);
            setTotalPages(response.totalPages || 0);
        } catch (error) {
            console.error("Failed to fetch promotion posts:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPosts();
    }, [currentPage]);

    const handlePageChange = (page) => {
        setCurrentPage(page);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };


    if (posts.length === 0) {
        return (
            <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
                <HeaderClient />

                <main className="max-w-7xl mx-auto mt-6 px-2 pb-6 flex-grow text-white">
                    <div className="flex flex-col items-center justify-center text-center max-w-2xl w-full mt-10 mb-10">
                        <h2 className="text-xl md:text-2xl font-semibold text-gray-300 mb-3">
                            Hiện chưa có khuyến mãi nào
                        </h2>

                        <p className="text-gray-500 max-w-sm leading-relaxed mb-8">
                            Các khuyến mãi đặc sắc đang được chúng tôi cập nhật. Vui lòng quay lại sau!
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
        <div className="min-h-screen bg-[#060b11] client-layout flex flex-col">
            <HeaderClient />

            <main className="max-w-7xl mx-auto mt-4 md:mt-6 px-4 md:px-0 pb-10 flex-grow text-white">
                <div className="text-center mb-4 md:mb-6">
                    <h1 className="text-[20px] md:text-[24px] font-bold">
                        Khuyến mãi
                    </h1>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                    {posts.map((post) => (
                        <PostCard key={post.id} post={post} onClick={() => navigate(`/promotion/${post.id}`)} />
                    ))}
                </div>

                <div className="flex justify-end mt-4">
                    {posts.length > 0 && (
                        <Pagination
                            currentPage={currentPage}
                            totalPages={totalPages}
                            onPageChange={handlePageChange}
                        />
                    )}
                </div>
            </main>

            <Footer />
        </div>
    );
};

export default PromotionPage;
