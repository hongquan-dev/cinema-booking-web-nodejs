const CinemaListItem = ({
    onClick,
    name,
    address,
    phoneNumber,
    createdAt
}) => {

    return (
        <div
            onClick={onClick}
            className="w-full grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-white p-4 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-sm md:text-sm overflow-hidden cursor-pointer"
        >

            <div className="col-span-6 md:col-span-3 font-medium text-blue-500 truncate hover:underline transition-all">
                {name}
            </div>

            <div className="hidden md:block md:col-span-5 text-gray-600 font-medium truncate">
                {address}
            </div>

            <div className="col-span-4 md:col-span-2 text-gray-700 font-medium text-right md:text-center whitespace-nowrap">
                {phoneNumber || "N/A"}
            </div>

            <div className="hidden md:block md:col-span-2 text-right text-gray-500 font-medium whitespace-nowrap">
                {createdAt}
            </div>
        </div>
    );
};

export default CinemaListItem;