const CustomButton = ({ title, icon: Icon, bgColor, hoverColor, textColor, onClick, disabled }) => {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={`flex items-center gap-1.5 px-3 py-1.5 ${bgColor} ${hoverColor} text-${textColor} rounded-md transition-all text-sm font-medium shadow-sm cursor-pointer`}
        >
            {Icon && <Icon size={16} />}
            {title}
        </button>
    )
}

export default CustomButton