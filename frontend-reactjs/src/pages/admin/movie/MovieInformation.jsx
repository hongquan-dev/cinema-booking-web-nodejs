import { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import SelectInput from '../../../components/admin/input/SelectInput';
import TabsInput from '../../../components/admin/input/TabsInput';
import TextField from '../../../components/admin/input/TextField';
import TrailerUrlField from '../../../components/admin/input/TrailerUrlField';
import { getYouTubeId } from '../../../utils/youtube';
import { ChevronLeft, Save, Image as ImageIcon, X, Menu, Film, Trash, Trash2 } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import { MovieModel } from '../../../models/Movie';
import movieApi from '../../../services/movieApi';
import { MOVIE_GENRES, MOVIE_FORMATS, MOVIE_LANGUAGES } from '../../../enums/movieConstants';

export default function MovieInformation() {
    const { id } = useParams();
    const location = useLocation();
    const [movieData, setMovieData] = useState(new MovieModel());
    const [imageFile, setImageFile] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [checkError, setCheckError] = useState(false);

    // Sidebar and breadcrumb states
    const breadcrumbPaths = ["Quản lí phim", "Danh sách phim", "Thông tin phim"];
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // Static options for select inputs
    const genreOptions = MOVIE_GENRES;
    const formatOptions = MOVIE_FORMATS;
    const languageOptions = MOVIE_LANGUAGES;

    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();
    const navigate = useNavigate();

    // Fetch movie details on component mount
    useEffect(() => {
        const fetchMovieDetail = async () => {
            try {
                setIsLoading(true);
                const response = await movieApi.getById(id);
                setMovieData(new MovieModel(response.data));
                setIsLoading(false);
                setCheckError(false);
            } catch (error) {
                console.error("Error fetching movie:", error);
                notify('Lỗi', 'Không thể lấy thông tin phim', 'error');
                setCheckError(true);
            }
        };

        if (id) fetchMovieDetail();
    }, [id]);

    // Update basic fields
    const handleInputChange = (key, value) => {
        setMovieData(prev => ({
            ...prev,
            [key]: value
        }));
    };

    // Manage arrays (Genres, Actors, etc.)
    const handleArrayChange = (key, item, isAdd = true) => {
        setMovieData(prev => {
            const currentList = prev[key] || [];
            const newList = isAdd
                ? (currentList.includes(item) ? currentList : [...currentList, item])
                : currentList.filter(i => i !== item);
            return { ...prev, [key]: newList };
        });
    };

    // Handle image selection for update
    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file);
            setMovieData(prev => ({
                ...prev,
                posterUrl: URL.createObjectURL(file)
            }));
        }
    };

    const handleClickUpdateMovieButton = async () => {
        if (!movieData.movieName.trim()) return await notify('Lỗi', 'Vui lòng nhập tên phim', 'error');
        if (movieData.selectedFormats.length === 0) return await notify('Lỗi', 'Vui lòng chọn hình thức chiếu', 'error');
        if (!movieData.description.trim()) return await notify('Lỗi', 'Vui lòng nhập mô tả', 'error');
        if (!movieData.ageRating) return await notify('Lỗi', 'Vui lòng nhập độ tuổi', 'error');
        if (movieData.selectedGenres.length === 0) return await notify('Lỗi', 'Vui lòng chọn thể loại', 'error');
        if (!movieData.duration) return await notify('Lỗi', 'Vui lòng nhập thời lượng', 'error');
        if (movieData.selectedDirectors.length === 0) return await notify('Lỗi', 'Vui lòng thêm đạo diễn', 'error');
        if (movieData.selectedLanguages.length === 0) return await notify('Lỗi', 'Vui lòng chọn ngôn ngữ', 'error');
        if (!movieData.releaseDate) {
            return await notify('Lỗi nhập liệu', 'Vui lòng chọn ngày ra mắt phim', 'error');
        }
        if (movieData.selectedCountries.length === 0) return await notify('Lỗi', 'Vui lòng thêm quốc gia', 'error');
        if (movieData.selectedActors.length === 0) return await notify('Lỗi', 'Vui lòng thêm diễn viên', 'error');
        if (movieData.trailerUrl?.trim() && !getYouTubeId(movieData.trailerUrl)) {
            return await notify('Lỗi', 'Link trailer phải là link video YouTube (hoặc để trống)', 'error');
        }

        setIsLoading(true);
        try {
            const { posterUrl, ...dataToSend } = movieData;

            const confirmed = await confirm('Xác nhận cập nhật', 'Bạn có chắc muốn cập nhật thông tin phim này?', 'info');
            if (confirmed) {
                await movieApi.update(id, dataToSend, imageFile);
                await notify('Thành công', 'Thông tin phim đã được cập nhật', 'success');
            }
        } catch (error) {
            console.error("Update error:", error);
            notify('Lỗi hệ thống', 'Không thể cập nhật phim', 'error');
        }
        finally {
            setIsLoading(false);
        }
    };

    const handleClickDeleteMovieButton = async () => {
        try {
            setIsLoading(true);
            const confirmed = await confirm('Xác nhận xóa', 'Bạn có chắc muốn xóa phim này? Hành động này không thể hoàn tác', 'danger');

            if (confirmed) {
                await movieApi.delete(id);
                await notify('Thành công', 'Phim đã được xóa', 'success');
                navigate('/admin/movies/list', {
                    state: {
                        restorePage: location.state?.fromPage,
                        restoreSearch: location.state?.fromSearch,
                        restoreSearchInput: location.state?.fromSearchInput
                    }
                });
            }
        } catch (error) {
            console.error("Delete error:", error);
            notify('Lỗi hệ thống', 'Không thể xóa phim', 'error');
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
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                <aside className={`bg-[#031428] text-white transition-all duration-300 ease-in-out 
                    ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                    fixed md:relative z-50 overflow-y-auto flex-none`}>
                    <div className="w-64 h-full">
                        <Sidebar />
                    </div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Film} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Sticky Action Bar with Update Button */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-200 bg-white">
                            <CustomButton
                                title="Quay lại"
                                icon={ChevronLeft}
                                bgColor="bg-white"
                                hoverColor="hover:bg-gray-200"
                                textColor={"black"}
                                onClick={() => navigate("/admin/movies/list", {
                                    state: {
                                        restorePage: location.state?.fromPage,
                                        restoreSearch: location.state?.fromSearch,
                                        restoreSearchInput: location.state?.fromSearchInput
                                    }
                                })}
                            />
                            <CustomButton
                                title="Cập nhật"
                                icon={Save}
                                bgColor="bg-[#4394C4]"
                                hoverColor="hover:bg-[#367da8]"
                                textColor={"white"}
                                onClick={handleClickUpdateMovieButton}
                                disabled={isLoading || checkError}
                            />
                            <CustomButton
                                title="Xóa"
                                icon={Trash2}
                                bgColor="bg-red-500"
                                hoverColor="hover:bg-red-600"
                                textColor={"white"}
                                onClick={handleClickDeleteMovieButton}
                                disabled={isLoading || checkError}
                            />
                        </div>

                        <div className="flex-1 overflow-y-auto mt-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1">
                                <div className="min-h-20">
                                    <TextField title={"Tên Phim"} placeholder={"Nhập tên phim"} value={movieData.movieName} onChange={(val) => handleInputChange('movieName', val)} required={!movieData.movieName} />
                                </div>
                                <div className="min-h-20">
                                    <SelectInput title={"Hình thức chiếu"} placeholder={"Chọn hình thức chiếu"} isSelect={true} options={formatOptions} value={movieData.selectedFormats} required={movieData.selectedFormats.length === 0} onSelect={(val) => handleArrayChange('selectedFormats', val, true)} onRemove={(val) => handleArrayChange('selectedFormats', val, false)} />
                                </div>

                                <div className="min-h-20">
                                    <TextField title={"Mô tả"} placeholder={"Nhập mô tả"} isTextArea={true} value={movieData.description} required={!movieData.description} onChange={(val) => handleInputChange('description', val)} />
                                </div>
                                <div className="min-h-20">
                                    <TextField title={"Độ tuổi xem phim"} placeholder={"Nhập độ tuổi"} type="number" value={movieData.ageRating} required={!movieData.ageRating} onChange={(val) => handleInputChange('ageRating', val)} />
                                </div>

                                <div className="min-h-20">
                                    <SelectInput title={"Thể loại"} placeholder={"Chọn thể loại"} isSelect={true} options={genreOptions} value={movieData.selectedGenres} required={movieData.selectedGenres.length === 0} onSelect={(val) => handleArrayChange('selectedGenres', val, true)} onRemove={(val) => handleArrayChange('selectedGenres', val, false)} />
                                </div>
                                <div className="min-h-20">
                                    <TextField title={"Thời lượng (phút)"} placeholder={"Nhập thời lượng"} type="number" value={movieData.duration} required={!movieData.duration} onChange={(val) => handleInputChange('duration', val)} />
                                </div>

                                <div className="min-h-20">
                                    <TabsInput title={"Đạo diễn"} placeholder={"Nhập tên đạo diễn"} value={movieData.selectedDirectors} required={movieData.selectedDirectors.length === 0} onAdd={(val) => handleArrayChange('selectedDirectors', val, true)} onRemove={(val) => handleArrayChange('selectedDirectors', val, false)} />
                                </div>
                                <div className="min-h-20">
                                    <SelectInput title={"Phụ đề"} placeholder={"Chọn phụ đề"} isSelect={true} options={languageOptions} value={movieData.selectedLanguages} required={movieData.selectedLanguages.length === 0} onSelect={(val) => handleArrayChange('selectedLanguages', val, true)} onRemove={(val) => handleArrayChange('selectedLanguages', val, false)} />
                                </div>

                                <div className="min-h-20">
                                    <TextField title={"Ngày ra mắt"} type="date" value={movieData.releaseDate} required={!movieData.releaseDate} onChange={(val) => handleInputChange('releaseDate', val)} />
                                </div>
                                <div className="min-h-20">
                                    <TabsInput title={"Quốc gia"} placeholder={"Nhập quốc gia"} value={movieData.selectedCountries} required={movieData.selectedCountries.length === 0} onAdd={(val) => handleArrayChange('selectedCountries', val, true)} onRemove={(val) => handleArrayChange('selectedCountries', val, false)} />
                                </div>

                                <div className="min-h-20 md:col-span-2">
                                    <TabsInput title={"Diễn viên"} placeholder={"Nhập tên diễn viên"} value={movieData.selectedActors} required={movieData.selectedActors.length === 0} onAdd={(val) => handleArrayChange('selectedActors', val, true)} onRemove={(val) => handleArrayChange('selectedActors', val, false)} />
                                </div>

                                <div className="min-h-20 md:col-span-2">
                                    <TrailerUrlField value={movieData.trailerUrl} onChange={(val) => handleInputChange('trailerUrl', val)} />
                                </div>

                                <div className="md:col-span-2 mt-1 mb-6">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Ảnh phim (Poster)</label>
                                    <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center bg-gray-50 hover:bg-gray-100 min-h-62.5">
                                        <input type="file" accept="image/*" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={handleImageChange} />
                                        {movieData.posterUrl ? (
                                            <div className="relative h-48">
                                                <img src={movieData.posterUrl} alt="Preview" className="h-full object-contain rounded-md shadow-md" />
                                                <button onClick={(e) => { e.preventDefault(); handleInputChange('posterUrl', null); }} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-lg hover:bg-red-600">
                                                    <X size={16} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="text-center">
                                                <ImageIcon className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                                                <p className="text-sm text-gray-500 font-semibold">Tải ảnh poster mới (nếu muốn thay đổi)</p>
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
