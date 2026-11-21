import { useState, useRef, useEffect } from 'react'
import { ChevronDown, X, Search } from 'lucide-react';

const InputForm = ({
    title,
    placeholder,
    required,
    isSelect = false,
    options = [],
    onSelect,
    value,
    onRemove,
    dropDownHeight = 'max-h-56',
    showSearch = false,
    onSearchChange,
    searchValue
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Handle clicking outside to close dropdown
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="w-full relative" ref={dropdownRef}>
            <label className="block text-sm font-medium text-gray-700 mb-2">
                {required && <span className="text-red-500 mr-1">*</span>}
                {title}
            </label>

            <div className="relative">
                <div
                    onClick={() => isSelect && setIsOpen(!isOpen)}
                    className={`w-full pl-3 pr-8 py-1.5 border border-gray-200 rounded-md 
                        text-sm transition-all duration-200 shadow-sm min-h-10 flex flex-wrap gap-2 items-center
                        ${isSelect ? 'cursor-pointer' : ''} 
                        ${isOpen ? 'ring-1 ring-sky-500 border-sky-500' : ''}`}
                >
                    {Array.isArray(value) && value.length > 0 ? (
                        value.map((item, index) => (
                            <span
                                key={index}
                                className="flex items-center gap-1 bg-sky-100 text-sky-700 pl-2 pr-1 py-0.5 rounded-md text-xs font-medium"
                            >
                                {item}
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onRemove(item);
                                    }}
                                    className="hover:bg-sky-200 rounded-full p-0.5 transition-colors cursor-pointer"
                                >
                                    <X size={12} />
                                </button>
                            </span>
                        ))
                    ) : (
                        <span className="text-gray-300 px-1">{placeholder}</span>
                    )}
                </div>

                {isSelect && (
                    <div className="absolute right-3 top-3 text-gray-400 pointer-events-none">
                        <ChevronDown size={16} className={`transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                    </div>
                )}
            </div>

            {/* Dropdown menu */}
            {isSelect && (
                <div className={`
                    absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-lg overflow-hidden
                    transition-all duration-200 ease-out origin-top
                    ${isOpen
                        ? 'opacity-100 scale-100 translate-y-0 visible'
                        : 'opacity-0 scale-95 -translate-y-2 invisible'}
                `}>
                    {/* Search box inside dropdown */}
                    {showSearch && (
                        <div className="p-2 border-b border-gray-100 sticky top-0 bg-white z-10">
                            <div className="relative">
                                <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                <input
                                    type="text"
                                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded focus:outline-none focus:border-sky-500"
                                    placeholder="Type and press Enter to search..."
                                    value={searchValue}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            // Search is handled by the parent via searchValue
                                            onSearchChange(searchValue, true);
                                        }
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    <div className={`${dropDownHeight} overflow-y-auto`}>
                        {options.length > 0 ? (
                            options.map((option, index) => (
                                <div
                                    key={index}
                                    className="px-4 py-2 text-sm text-gray-700 hover:bg-sky-50 hover:text-sky-700 cursor-pointer"
                                    onClick={() => {
                                        onSelect(option);
                                        setIsOpen(false);
                                    }}
                                >
                                    {option}
                                </div>
                            ))
                        ) : (
                            <div className="px-4 py-3 text-xs text-gray-400 text-center italic">
                                Không tìm thấy dữ liệu
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

export default InputForm;