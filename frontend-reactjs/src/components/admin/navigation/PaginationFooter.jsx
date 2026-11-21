const PaginationFooter = ({
    pagination,
    onPageChange,
    unitName = "mục"
}) => {
    const {
        currentPage = 1,
        totalPages = 1,
        totalItems = 0,
        pageSize = 10
    } = pagination || {};

    const fromIndex = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    const toIndex = Math.min(currentPage * pageSize, totalItems);

    return (
        <div className="flex-none h-12 border-t border-gray-100 flex items-center justify-end md:justify-between px-4 text-sm text-gray-600 bg-white">

            {/* Summary: Left side (Hidden on mobile) */}
            <div className="hidden md:block font-medium">
                Hiển thị {fromIndex} - {toIndex} trên {totalItems} {unitName}
            </div>

            {/* Controls: Right side */}
            <div className="flex gap-2">
                <button
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                    Trước
                </button>

                <span className="px-3 py-1 bg-blue-500 text-white rounded min-w-15 text-center font-medium shadow-sm">
                    {currentPage} / {totalPages || 1}
                </span>

                <button
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                    Sau
                </button>
            </div>
        </div>
    );
};

export default PaginationFooter;