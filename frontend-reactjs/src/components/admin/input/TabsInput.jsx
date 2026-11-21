import { useState } from 'react'
import { X, Plus } from 'lucide-react';

const TextInput = ({ title, placeholder, required = true, value = [], onAdd, onRemove }) => {
    const [inputValue, setInputValue] = useState('');

    /* Internal function to process and add new tag logic */
    const processAdd = () => {
        if (inputValue.trim() !== '') {
            if (!value.includes(inputValue.trim())) {
                onAdd(inputValue.trim());
            }
            setInputValue('');
        }
    };

    /* Handle Enter key press to trigger add logic */
    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            processAdd();
        }
    };

    return (
        <div className="w-full relative">
            {/* Field label with optional required star */}
            <label className="block text-sm font-medium text-gray-700 mb-2">
                {required && <span className="text-red-500 mr-1">*</span>}
                {title}
            </label>

            <div
                className="w-full px-3 py-1.5 border border-gray-200 rounded-md 
                text-sm transition-all duration-200 shadow-sm min-h-10 flex flex-wrap gap-2 items-center
                focus-within:ring-1 focus-within:ring-sky-500 focus-within:border-sky-500 bg-white"
            >
                {/* Map through value array to display tags */}
                {Array.isArray(value) && value.map((item, index) => (
                    <span
                        key={index}
                        className="flex items-center gap-1 bg-sky-100 text-sky-700 pl-2 pr-1 py-0.5 rounded-md text-xs font-medium"
                    >
                        {item}
                        <button
                            type="button"
                            onClick={() => onRemove(item)}
                            className="hover:bg-sky-200 rounded-full p-0.5 transition-colors cursor-pointer"
                        >
                            <X size={12} />
                        </button>
                    </span>
                ))}

                {/* Input area for typing and action button */}
                <div className="flex-1 flex items-center gap-2">
                    <input
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={value.length === 0 ? placeholder : ""}
                        className="flex-1 outline-none min-w-30 bg-transparent text-gray-700"
                    />

                    {/* Add button visible only when there is input text */}
                    {inputValue.trim() !== '' && (
                        <button
                            type="button"
                            onClick={processAdd}
                            className="p-1 bg-sky-500 text-white rounded-full hover:bg-sky-600 transition-colors shadow-sm cursor-pointer"
                        >
                            <Plus size={14} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

export default TextInput