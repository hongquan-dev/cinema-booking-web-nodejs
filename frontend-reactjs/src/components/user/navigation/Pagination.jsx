const Pagination = ({ currentPage, totalPages, onPageChange }) => {
    return (
        <div className="flex items-center justify-center gap-2">
            {/* Previous Button */}
            <button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="cursor-pointer px-4 py-1.5 rounded-md border border-gray-800 text-[14px] text-gray-300 hover:border-gray-600 hover:bg-[#1a1d23] transition-all duration-300 disabled:opacity-30 disabled:cursor-not-allowed"
            >
                Quay lại
            </button>

            {/* Next Button */}
            <button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="cursor-pointer px-4 py-1.5 rounded-md border border-gray-700 bg-transparent text-[14px] text-white font-medium hover:border-gray-500 hover:bg-[#1a1d23] transition-all duration-300 disabled:opacity-30 disabled:cursor-not-allowed"
            >
                Tiếp theo
            </button>
        </div>
    );
};

export default Pagination;