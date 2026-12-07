import { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import SelectInput from '../../../components/admin/input/SelectInput';
import TextField from '../../../components/admin/input/TextField';
import { ChevronLeft, Save, Image as ImageIcon, X, Menu, FileText, Trash2 } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import postApi from '../../../services/postApi';
import { getErrorMessage } from '../../../utils/errorMessage';
import { PostCategoryLabels, PostStatusLabels } from '../../../enums/postEnum';

export default function PostInformation() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();

    const [postData, setPostData] = useState({
        title: "",
        description: "",
        content: "",
        category: "",
        status: "",
        thumbnailUrl: null
    });
    const [imageFile, setImageFile] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isError, setIsError] = useState(false);

    // Sidebar and breadcrumb states
    const breadcrumbPaths = ["Quản lí bài viết", "Danh sách bài viết", "Thông tin bài viết"];

    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // Fetch post details on mount
    useEffect(() => {
        const fetchPostDetail = async () => {
            try {
                const response = await postApi.getById(id);
                setPostData(response.data);
                setIsError(false);
            } catch (error) {
                console.error("Error fetching post:", error);
                notify('Lỗi', 'Không thể lấy thông tin bài viết', 'error');
                setIsError(true);
            }
        };

        if (id) fetchPostDetail();
    }, [id]);

    // Update simple fields
    const handleInputChange = (key, value) => {
        setPostData(prev => ({ ...prev, [key]: value }));
    };

    // Handle image selection for update
    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file);
            setPostData(prev => ({
                ...prev,
                thumbnailUrl: URL.createObjectURL(file)
            }));
        }
    };

    const handleClickUpdatePostButton = async () => {
        // 1. Validation
        if (!postData.title.trim()) return await notify('Lỗi', 'Vui lòng nhập tiêu đề bài viết', 'error');
        if (!postData.category) return await notify('Lỗi', 'Vui lòng chọn danh mục', 'error');
        if (!postData.description.trim()) return await notify('Lỗi', 'Vui lòng nhập mô tả ngắn', 'error');
        if (!postData.content.trim()) return await notify('Lỗi', 'Vui lòng nhập nội dung bài viết', 'error');

        setIsLoading(true);
        // 2. Proceed with Update API call
        try {
            const confirmed = await confirm('Xác nhận cập nhật', 'Bạn có chắc muốn cập nhật bài viết này?', 'info');
            if (confirmed) {
                const { thumbnailUrl, ...dataToSend } = postData;
                await postApi.update(id, dataToSend, imageFile);
                await notify('Thành công', 'Bài viết đã được cập nhật!', 'success');
            }
        } catch (error) {
            const msg = getErrorMessage(error, 'Cập nhật thất bại');
            notify('Lỗi hệ thống', msg, 'error');
        }
        finally {
            setIsLoading(false);
        }
    };

    const handleClickDeletePostButton = async () => {
        setIsLoading(true);
        try {
            const confirmed = await confirm('Xác nhận xóa', 'Bạn có chắc muốn xóa bài viết này? Hành động này không thể hoàn tác.', 'danger');
            if (confirmed) {
                await postApi.delete(id);
                await notify('Thành công', 'Bài viết đã được xóa!', 'success');
                navigate('/admin/posts/list', { state: location.state });
            }
        } catch (error) {
            notify('Lỗi hệ thống', 'Không thể xóa bài viết', 'error');
        }
        finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}
            {ConfirmComponent}

            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Admin" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                <aside className={`bg-[#031428] text-white transition-all duration-300 ease-in-out 
                    ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                    fixed md:relative z-50 overflow-y-auto flex-none`}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={FileText} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-white rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-200 bg-white">
                            <CustomButton title="Quay lại" icon={ChevronLeft} bgColor="bg-white" hoverColor="hover:bg-gray-200" textColor="black" onClick={() => navigate("/admin/posts/list", { state: location.state })} />
                            <CustomButton title="Cập nhật" icon={Save} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor="white" onClick={handleClickUpdatePostButton} disabled={isLoading || isError} />
                            <CustomButton title="Xóa" icon={Trash2} bgColor="bg-red-500" hoverColor="hover:bg-red-600" textColor="white" onClick={handleClickDeletePostButton} disabled={isLoading || isError} />
                        </div>

                        {/* Form Body */}
                        <div className="flex-1 overflow-y-auto mt-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1">

                                {/* Title */}
                                <div className="min-h-20">
                                    <TextField title="Tiêu đề bài viết" placeholder="Nhập tiêu đề..." value={postData.title} onChange={(val) => handleInputChange('title', val)} required={!postData.title} />
                                </div>

                                {/* Category */}
                                <div className="min-h-20">
                                    <SelectInput
                                        title="Danh mục"
                                        placeholder="Chọn danh mục"
                                        isSelect={true}
                                        options={Object.values(PostCategoryLabels)}
                                        value={postData.category ? [PostCategoryLabels[postData.category]] : []}
                                        required={!postData.category}
                                        onSelect={(label) => {
                                            const key = Object.keys(PostCategoryLabels).find(k => PostCategoryLabels[k] === label);
                                            handleInputChange('category', key);
                                        }}
                                        onRemove={() => handleInputChange('category', "")}
                                    />
                                </div>

                                {/* Status */}
                                <div className="min-h-20">
                                    <SelectInput
                                        title="Trạng thái xuất bản"
                                        placeholder="Chọn trạng thái"
                                        isSelect={true}
                                        options={Object.values(PostStatusLabels)}
                                        value={postData.status ? [PostStatusLabels[postData.status]] : []}
                                        onSelect={(label) => {
                                            const key = Object.keys(PostStatusLabels).find(k => PostStatusLabels[k] === label);
                                            handleInputChange('status', key);
                                        }}
                                        onRemove={() => handleInputChange('status', "")}
                                    />
                                </div>

                                {/* Short Description */}
                                <div className="min-h-20">
                                    <TextField title="Mô tả ngắn" placeholder="Tóm tắt nội dung bài viết..." value={postData.description} onChange={(val) => handleInputChange('description', val)} required={!postData.description} />
                                </div>

                                {/* Content Editor */}
                                <div className="min-h-40 md:col-span-2">
                                    <TextField
                                        title="Nội dung chi tiết"
                                        placeholder="Viết nội dung bài viết tại đây..."
                                        isTextArea={true}
                                        height={40}
                                        value={postData.content}
                                        onChange={(val) => handleInputChange('content', val)}
                                        required={!postData.content}
                                    />
                                </div>

                                {/* Thumbnail Upload Area */}
                                <div className="md:col-span-2 mt-1 mb-6">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Ảnh đại diện (Thumbnail)</label>
                                    <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center bg-gray-50 hover:bg-gray-100 min-h-62.5">
                                        <input type="file" accept="image/*" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={handleImageChange} />
                                        {postData.thumbnailUrl ? (
                                            <div className="relative h-48">
                                                <img src={postData.thumbnailUrl} alt="Preview" className="h-full object-contain rounded-md shadow-md" />
                                                <button onClick={(e) => {
                                                    e.preventDefault();
                                                    handleInputChange('thumbnailUrl', null);
                                                    setImageFile(null);
                                                }} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-lg hover:bg-red-600">
                                                    <X size={16} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="text-center">
                                                <ImageIcon className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                                                <p className="text-sm text-gray-500 font-semibold">Tải ảnh mới (nếu muốn thay đổi)</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
