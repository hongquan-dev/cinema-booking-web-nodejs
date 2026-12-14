import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import SelectInput from '../../../components/admin/input/SelectInput';
import TabsInput from '../../../components/admin/input/TabsInput';
import TextField from '../../../components/admin/input/TextField';
import TrailerUrlField from '../../../components/admin/input/TrailerUrlField';
import { getYouTubeId } from '../../../utils/youtube';
import { ChevronLeft, Plus, Image as ImageIcon, X } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import { Film, Menu } from 'lucide-react';
import useNotification from '../../../hooks/useNotification';
import { MovieModel } from '../../../models/Movie';
import movieApi from '../../../services/movieApi';
import { MOVIE_GENRES, MOVIE_FORMATS, MOVIE_LANGUAGES } from '../../../enums/movieConstants';

export default function AddMovie() {
    // State for movie data
    const [movieData, setMovieData] = useState(new MovieModel());
    const [imageFile, setImageFile] = useState(null);
    const [isLoading, setIsLoading] = useState(false);

    // State for bread crumb, sidebar
    const breadcrumbPaths = ["Quản lí phim", "Tạo phim"];
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // Master data for select-only fields
    const genreOptions = MOVIE_GENRES;
    const formatOptions = MOVIE_FORMATS;
    const languageOptions = MOVIE_LANGUAGES;

    // State for notification, confirm
    const { notify, NotificationComponent } = useNotification();
    const navigate = useNavigate();

    // Generic function to update simple fields (text, number, date)
    const handleInputChange = (key, value) => {
        setMovieData(prev => ({
            ...prev,
            [key]: value
        }));
    };

    // Generic function to manage array-based fields (Genres, Actors, etc.)
    const handleArrayChange = (key, item, isAdd = true) => {
        setMovieData(prev => {
            const currentList = prev[key] || [];
            const newList = isAdd
                ? (currentList.includes(item) ? currentList : [...currentList, item])
                : currentList.filter(i => i !== item);
            return { ...prev, [key]: newList };
        });
    };

    // Handle image selection and preview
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

    const handleClickAddMovieButton = async () => {
        if (!movieData.movieName.trim()) {
            return await notify('Lỗi nhập liệu', 'Vui lòng nhập tên phim', 'error');
        }
        if (movieData.selectedFormats.length === 0) {
            return await notify('Lỗi nhập liệu', 'Vui lòng chọn ít nhất một hình thức chiếu', 'error');
        }
        if (!movieData.description.trim()) {
            return await notify('Lỗi nhập liệu', 'Vui lòng nhập mô tả chi tiết cho phim', 'error');
        }
        if (!movieData.ageRating) {
            return await notify('Lỗi nhập liệu', 'Vui lòng nhập độ tuổi quy định cho phim', 'error');
        }
        if (movieData.selectedGenres.length === 0) {
            return await notify('Lỗi nhập liệu', 'Vui lòng chọn ít nhất một thể loại phim', 'error');
        }
        if (!movieData.duration) {
            return await notify('Lỗi nhập liệu', 'Vui lòng nhập thời lượng phim', 'error');
        }
        if (movieData.selectedDirectors.length === 0) {
            return await notify('Lỗi nhập liệu', 'Vui lòng thêm ít nhất một đạo diễn', 'error');
        }
        if (movieData.selectedLanguages.length === 0) {
            return await notify('Lỗi nhập liệu', 'Vui lòng chọn ngôn ngữ hoặc phụ đề', 'error');
        }
        if (!movieData.releaseDate) {
            return await notify('Lỗi nhập liệu', 'Vui lòng chọn ngày ra mắt phim', 'error');
        }

        if (movieData.selectedCountries.length === 0) {
            return await notify('Lỗi nhập liệu', 'Vui lòng thêm ít nhất một quốc gia phát hành', 'error');
        }
        if (movieData.selectedActors.length === 0) {
            return await notify('Lỗi nhập liệu', 'Vui lòng thêm ít nhất một diễn viên', 'error');
        }
        if (movieData.trailerUrl?.trim() && !getYouTubeId(movieData.trailerUrl)) {
            return await notify('Lỗi nhập liệu', 'Link trailer phải là link video YouTube (hoặc để trống)', 'error');
        }

        setIsLoading(true);
        try {
            const { posterUrl, ...dataToSend } = movieData;
            const response = await movieApi.create(dataToSend, imageFile);
            await notify('Thành công', 'Phim đã được tạo thành công', 'success');

            navigate('/admin/movies/list');

        } catch (error) {
            console.error("Lỗi khi tạo phim:", error);
            notify('Lỗi hệ thống', 'Tạo phim thất bại', 'error');
        }
        finally {
            setIsLoading(false);
        }
    }

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}

            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            {/* Horizontal layout container for the sidebar and the main content area */}
            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">

                {/* Mobile Backdrop: Dark overlay when sidebar is open on small screens */}
                {isSidebarOpen && (
                    <div
                        className="fixed inset-0 bg-black/50 z-40 md:hidden"
                        onClick={() => setIsSidebarOpen(false)}
                    />
                )}

                {/* Sidebar: Overlays on mobile (absolute), pushes content on desktop (relative) */}
                <aside className={`
                    bg-[#031428] text-white transition-all duration-300 ease-in-out 
                    ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                    fixed md:relative z-50 overflow-y-auto flex-none
                `}>
                    <div className="w-64 h-full">
                        <Sidebar />
                    </div>
                </aside>

                {/* Primary scrollable main content area for the movie creation form */}
                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">

                    {/* Toolbar containing the sidebar toggle button and navigation breadcrumbs */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Film} />
                    </div>

                    {/* Content card container with white background and rounded corners */}
                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">

                        {/* Sticky action bar with buttons for navigation and form submission */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-200 bg-white">
                            <CustomButton title="Quay lại" icon={ChevronLeft} bgColor="bg-white" hoverColor="hover:bg-gray-200" textColor={"black"} onClick={() => { navigate("/admin/movies/list") }} disabled={isLoading} />
                            <CustomButton title="Tạo phim" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={handleClickAddMovieButton} disabled={isLoading} />
                        </div>

                        {/* Scrollable body for all movie-related input fields */}
                        <div className="flex-1 overflow-y-auto mt-4">

                            {/* Grid system for organizing input fields into two columns on desktop */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-1">

                                {/* Section for movie title and projection format selection */}
                                <div className="min-h-20">
                                    <TextField title={"Tên Phim"} placeholder={"Hãy nhập tên phim"} value={movieData.movieName} onChange={(val) => handleInputChange('movieName', val)} required={!movieData.movieName} />
                                </div>
                                <div className="min-h-20">
                                    <SelectInput title={"Hình thức chiếu"} placeholder={"Hãy chọn hình thức chiếu"} isSelect={true} options={formatOptions} value={movieData.selectedFormats} required={movieData.selectedFormats.length === 0} onSelect={(val) => handleArrayChange('selectedFormats', val, true)} onRemove={(val) => handleArrayChange('selectedFormats', val, false)} />
                                </div>

                                {/* Section for movie description and audience age rating */}
                                <div className="min-h-20">
                                    <TextField title={"Mô tả"} placeholder={"Hãy nhập mô tả chi tiết phim"} isTextArea={true} value={movieData.description} required={!movieData.description} onChange={(val) => handleInputChange('description', val)} />
                                </div>
                                <div className="min-h-20">
                                    <TextField title={"Độ tuổi xem phim"} placeholder={"Hãy nhập độ tuổi xem phim"} type="number" value={movieData.ageRating} required={!movieData.ageRating} onChange={(val) => handleInputChange('ageRating', val)} />
                                </div>

                                {/* Section for movie genre and duration in minutes */}
                                <div className="min-h-20">
                                    <SelectInput title={"Thể loại"} placeholder={"Hãy chọn thể loại"} isSelect={true} options={genreOptions} value={movieData.selectedGenres} required={movieData.selectedGenres.length === 0} onSelect={(val) => handleArrayChange('selectedGenres', val, true)} onRemove={(val) => handleArrayChange('selectedGenres', val, false)} />
                                </div>
                                <div className="min-h-20">
                                    <TextField title={"Thời lượng (phút)"} placeholder={"Hãy nhập thời lượng phim"} type="number" value={movieData.duration} required={!movieData.duration} onChange={(val) => handleInputChange('duration', val)} />
                                </div>

                                {/* Section for director tags and subtitle/language selection */}
                                <div className="min-h-20">
                                    <TabsInput title={"Đạo diễn"} placeholder={"Nhập tên đạo diễn"} value={movieData.selectedDirectors} required={movieData.selectedDirectors.length === 0} onAdd={(val) => handleArrayChange('selectedDirectors', val, true)} onRemove={(val) => handleArrayChange('selectedDirectors', val, false)} />
                                    <p className="text-[11px] text-gray-400 mt-1 ml-1 italic">Nhấn Enter hoặc nhấn dấu + để thêm</p>
                                </div>
                                <div className="min-h-20">
                                    <SelectInput title={"Phụ đề"} placeholder={"Hãy chọn ngôn ngữ/phụ đề"} isSelect={true} options={languageOptions} value={movieData.selectedLanguages} required={movieData.selectedLanguages.length === 0} onSelect={(val) => handleArrayChange('selectedLanguages', val, true)} onRemove={(val) => handleArrayChange('selectedLanguages', val, false)} />
                                </div>

                                {/* Section for release date and distribution countries */}
                                <div className="min-h-20">
                                    <TextField title={"Ngày ra mắt"} type="date" value={movieData.releaseDate} required={!movieData.releaseDate} onChange={(val) => handleInputChange('releaseDate', val)} />
                                </div>
                                <div className="min-h-20">
                                    <TabsInput title={"Quốc gia được phát hành"} placeholder={"Nhập quốc gia"} value={movieData.selectedCountries} required={movieData.selectedCountries.length === 0} onAdd={(val) => handleArrayChange('selectedCountries', val, true)} onRemove={(val) => handleArrayChange('selectedCountries', val, false)} />
                                    <p className="text-[11px] text-gray-400 mt-1 ml-1 italic">Nhấn Enter hoặc nhấn dấu + để thêm</p>
                                </div>

                                {/* Full-width row for tagging movie actors */}
                                <div className="min-h-20 md:col-span-2">
                                    <TabsInput title={"Diễn viên"} placeholder={"Nhập tên diễn viên"} value={movieData.selectedActors} required={movieData.selectedActors.length === 0} onAdd={(val) => handleArrayChange('selectedActors', val, true)} onRemove={(val) => handleArrayChange('selectedActors', val, false)} />
                                    <p className="text-[11px] text-gray-400 mt-1 ml-1 italic">Nhấn Enter hoặc nhấn dấu + để thêm</p>
                                </div>

                                <div className="min-h-20 md:col-span-2">
                                    <TrailerUrlField value={movieData.trailerUrl} onChange={(val) => handleInputChange('trailerUrl', val)} />
                                </div>

                                {/* Upload area for movie poster with image preview functionality */}
                                <div className="md:col-span-2 mt-1 mb-6">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Ảnh phim (Poster)</label>
                                    <div className="relative border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer min-h-62.5">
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
                                                <p className="text-sm text-gray-500 font-semibold">Tải ảnh poster phim lên</p>
                                                <p className="text-xs text-gray-400 mt-1">Hỗ trợ JPG, PNG, WEBP</p>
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
