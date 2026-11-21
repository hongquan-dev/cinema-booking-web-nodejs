import { ChevronLeft, ChevronRight } from 'lucide-react';

const RevenueTable = ({ title, header, data, pagination, setPagination, showViewAll = true, onClick }) => (
    <div className="flex-1 bg-white border border-gray-200 rounded-lg p-4 shadow-sm flex flex-col justify-between">
        {/* Content */}
        <div>
            <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm md:text-base font-semibold">{title}</h3>
                {showViewAll && (
                    <span
                        onClick={onClick}
                        className="text-blue-600 text-sm font-medium cursor-pointer hover:underline"
                    >
                        Xem tất cả
                    </span>
                )}
            </div>
            <table className="w-full text-sm mb-4">
                <thead>
                    <tr className="text-black font-bold border-b border-gray-200 bg-gray-50">
                        <th className="text-left font-medium px-3 py-3">{header}</th>
                        <th className="text-left font-medium px-3 py-2">Tổng vé</th>
                        <th className="text-right font-medium px-3 py-2">Doanh thu</th>
                    </tr>
                </thead>
                <tbody>
                    {(!data || data.length === 0) ? (
                        <tr>
                            <td colSpan="3" className="px-3 py-6 text-center text-gray-500 italic font-medium">
                                Không có dữ liệu để hiển thị
                            </td>
                        </tr>
                    ) : (
                        data.map((row, idx) => (
                            <tr key={idx} className="border-b border-gray-200 last:border-none hover:bg-gray-50">
                                <td className="px-3 py-3 text-left text-blue-500 font-medium">{row.name}</td>
                                <td className="px-3 py-3 text-left">{row.tickets}</td>
                                <td className="px-3 py-3 text-right">{row.revenue}</td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>

        {/* Pagination */}
        {pagination && setPagination && (
            <div className="flex justify-end items-center mt-auto pt-2 space-x-1">
                <button
                    disabled={pagination.currentPage === 1}
                    onClick={() => setPagination(prev => ({ ...prev, currentPage: prev.currentPage - 1 }))}
                    className="px-1 py-1 border border-gray-300 rounded-md bg-white text-gray-700 font-semibold hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                    <ChevronLeft size={18} />
                </button>
                <span className="text-gray-700 font-semibold px-2">{pagination.currentPage}</span>
                <button
                    disabled={pagination.currentPage >= pagination.totalPages}
                    onClick={() => setPagination(prev => ({ ...prev, currentPage: prev.currentPage + 1 }))}
                    className="px-1 py-1 border border-gray-300 rounded-md bg-white text-gray-700 font-semibold hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                    <ChevronRight size={18} />
                </button>
            </div>
        )}
    </div>
);

export default RevenueTable;