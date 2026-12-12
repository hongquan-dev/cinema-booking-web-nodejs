import React from 'react';
import { AlertCircle, CheckCircle2, AlertTriangle, X, Info } from 'lucide-react';

export default function NotificationDialog({ title, message, type = 'info', onClose }) {
    // Define styles and icons based on notification type
    const typeConfig = {
        success: {
            icon: <CheckCircle2 className="w-5 h-5 text-green-500" />,
            bgColor: 'bg-green-50',
            buttonColor: 'bg-green-600 hover:bg-green-700',
        },
        error: {
            icon: <AlertCircle className="w-5 h-5 text-red-500" />,
            bgColor: 'bg-red-50',
            buttonColor: 'bg-red-600 hover:bg-red-700',
        },
        warning: {
            icon: <AlertTriangle className="w-5 h-5 text-amber-500" />,
            bgColor: 'bg-amber-50',
            buttonColor: 'bg-amber-600 hover:bg-amber-700',
        },
        info: {
            icon: <Info className="w-5 h-5 text-blue-500" />,
            bgColor: 'bg-blue-50',
            buttonColor: 'bg-blue-600 hover:bg-blue-700',
        }
    };

    // Fallback to 'info' if type is not recognized
    const config = typeConfig[type] || typeConfig.info;

    return (
        <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200 p-4">

            {/* Modal Box */}
            <div className="bg-white w-full max-w-[320px] rounded-xl shadow-2xl transform transition-all animate-in zoom-in-95 duration-200 overflow-hidden">

                {/* Header Section */}
                <div className="flex items-start justify-between px-5 py-4">
                    <div className="flex items-center gap-2.5">
                        {/* Dynamic background color for icon container */}
                        <div className={`p-1.5 ${config.bgColor} rounded-lg`}>
                            {config.icon}
                        </div>
                        <h3 className="text-base font-bold text-gray-800">
                            {title}
                        </h3>
                    </div>
                    <button
                        onClick={() => onClose(false)}
                        className="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-gray-100 rounded-full cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body Section */}
                <div className="px-5 pb-6">
                    <p className="text-sm text-gray-600 leading-snug">
                        {message}
                    </p>
                </div>

                {/* Footer Section */}
                <div className="px-5 py-3 border-t border-gray-50 flex justify-end">
                    <button
                        onClick={() => onClose(true)}
                        // Dynamic button color based on type
                        className={`px-5 py-2 ${config.buttonColor} text-white text-sm font-semibold mb-0.5 rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer`}
                    >
                        Đồng ý
                    </button>
                </div>
            </div>
        </div>
    );
}