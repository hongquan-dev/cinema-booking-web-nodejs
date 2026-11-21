import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

const TableSelect = ({
    label,
    value,
    onChange,
    options = [],
    optionsLabels = {},
    placeholder = "Tất cả",
    className = ""
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (val) => {
        onChange(val);
        setIsOpen(false);
    };

    return (
        <div className={`flex items-center gap-2 flex-1 min-w-[120px] relative ${className}`} ref={dropdownRef}>
            {label && (
                <span className="shrink-0 hidden sm:inline text-gray-900 font-bold text-[11px] uppercase">
                    {label}
                </span>
            )}

            <div className="relative flex-1">
                <div
                    onClick={() => setIsOpen(!isOpen)}
                    className={`w-full bg-white border rounded pl-2 pr-7 py-1 text-[11px] font-normal text-gray-700 
                               cursor-pointer transition-all duration-200 flex items-center min-h-[26px]
                               ${isOpen ? 'border-sky-500 ring-1 ring-sky-200' : 'border-gray-300 hover:border-sky-400'}`}
                >
                    <span className="truncate">
                        {value ? (optionsLabels[value] || value) : placeholder}
                    </span>

                    <div className={`absolute right-1.5 top-1/2 -translate-y-1/2 transition-transform duration-200 
                                    text-gray-400 ${isOpen ? 'rotate-180 text-sky-500' : ''}`}>
                        <ChevronDown size={14} />
                    </div>
                </div>

                <div className={`
                    absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded shadow-lg overflow-hidden
                    transition-all duration-200 origin-top
                    ${isOpen
                        ? 'opacity-100 scale-y-100 visible'
                        : 'opacity-0 scale-y-95 invisible pointer-events-none'}
                `}>
                    <div
                        className="py-1 max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            onClick={() => handleSelect("")}
                            className={`px-3 py-1.5 text-[11px] cursor-pointer transition-colors
                                       ${value === "" ? 'bg-sky-50 text-sky-600 font-medium' : 'text-gray-700 hover:bg-gray-50'}`}
                        >
                            {placeholder}
                        </div>

                        {options.map((val) => (
                            <div
                                key={val}
                                onClick={() => handleSelect(val)}
                                className={`px-3 py-1.5 text-[11px] cursor-pointer transition-colors font-medium
                                           ${value === val ? 'bg-sky-50 text-sky-600 font-medium' : 'text-gray-700 hover:bg-gray-50 font-medium'}`}
                            >
                                {optionsLabels[val] || val}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TableSelect;