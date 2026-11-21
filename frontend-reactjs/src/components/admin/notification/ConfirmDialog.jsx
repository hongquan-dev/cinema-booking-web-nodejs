import React from 'react';
import { AlertTriangle, LogOut, X, HelpCircle } from 'lucide-react';

export default function ConfirmDialog({ title, message, onClose, type }) {
  // Check if the current mode is 'danger' (Delete) or 'info' (Exit/Standard)
  const isDanger = type === 'danger';

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200 p-4">

      {/* Modal Box: Compact width for confirmation tasks */}
      <div className="bg-white w-full max-w-85 rounded-xl shadow-2xl transform transition-all animate-in zoom-in-95 duration-200 overflow-hidden">

        {/* Header: Title and Close button */}
        <div className="flex items-start justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            {/* Conditional icon and color based on type */}
            <div className={`p-1.5 rounded-lg ${isDanger ? 'bg-red-50' : 'bg-blue-50'}`}>
              {isDanger ? (
                <AlertTriangle className="w-5 h-5 text-red-500" />
              ) : (
                <HelpCircle className="w-5 h-5 text-blue-500" />
              )}
            </div>
            <h3 className="text-base font-bold text-gray-800 leading-tight">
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

        {/* Body: Additional details if provided */}
        {message && (
          <div className="px-5 pb-4 mb-3">
            <p className="text-sm text-gray-500 leading-snug">
              {message}
            </p>
          </div>
        )}

        {/* Footer: Action buttons aligned to the right */}
        <div className="px-5 py-4 bg-gray-50/50 flex justify-end gap-3 border-t border-gray-100">
          <button
            onClick={() => onClose(false)}
            className="px-4 py-2 bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg transition-all active:scale-95 cursor-pointer"
          >
            Thoát
          </button>
          <button
            onClick={() => onClose(true)}
            className={`px-5 py-2 text-white text-sm font-semibold rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer ${isDanger
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-[#4394C4] hover:bg-[#367da8]'
              }`}
          >
            Có
          </button>
        </div>
      </div>
    </div>
  );
}