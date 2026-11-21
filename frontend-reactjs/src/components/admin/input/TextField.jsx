const TextField = ({ title, placeholder, required = true, value, onChange, type = "text", isTextArea = false, height = 20 }) => {
    const baseInputClasses = `w-full px-3 py-1.5 border border-gray-200 rounded-md 
        text-sm transition-all duration-200 shadow-sm outline-none 
        focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white text-gray-700 placeholder:text-gray-300`;

    return (
        <div className="w-full relative">
            <label className="block text-sm font-medium text-gray-700 mb-2">
                {required && <span className="text-red-500 mr-1">*</span>}
                {title}
            </label>

            <div className="relative">
                {isTextArea ? (
                    <textarea
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        placeholder={placeholder}
                        rows={3}
                        className={`${baseInputClasses} min-h-${height} resize-none`}
                    />
                ) : (
                    <input
                        type={type}
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        placeholder={placeholder}
                        className={`${baseInputClasses} min-h-10`}
                    />
                )}
            </div>
        </div>
    )
}

export default TextField