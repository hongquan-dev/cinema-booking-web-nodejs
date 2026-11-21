const LoadingView = () => {
    return (
        <div className="min-h-screen bg-[#060b11] flex flex-col items-center justify-center">
            <div className="relative">
                <div className="w-15 h-15 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin"></div>
            </div>

            <div className="flex flex-col items-center gap-2 mt-6">
                <h2 className="text-white text-md font-bold tracking-[0.2em] uppercase animate-pulse">
                    Đang tải dữ liệu
                </h2>
                <div className="flex gap-1">
                    <span className="w-2 h-2 bg-red-600 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-2 h-2 bg-red-600 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-2 h-2 bg-red-600 rounded-full animate-bounce"></span>
                </div>
            </div>

            <p className="text-gray-500 text-sm italic mt-2">Vui lòng chờ trong giây lát...</p>
        </div>
    );
};

export default LoadingView;