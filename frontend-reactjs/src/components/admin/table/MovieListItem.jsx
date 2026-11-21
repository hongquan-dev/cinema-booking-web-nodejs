const MovieListItem = ({
    onClick,
    movieName,
    releaseYear,
    genres = [],
    schedule,
    status,
    createdAt
}) => {

    const statusStyles = status === "Công khai"
        ? "bg-green-50 text-green-600 border-green-200"
        : "bg-red-50 text-red-600 border-red-200";

    return (
        <div onClick={onClick} className="cursor-pointer w-full grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-white p-4 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-xs md:text-sm overflow-hidden">

            <div className="col-span-7 md:col-span-3 font-medium text-blue-500 truncate cursor-pointer hover:underline transition-all">
                {movieName}
            </div>

            <div className="hidden md:block md:col-span-1 text-gray-600 font-medium whitespace-nowrap">
                {releaseYear}
            </div>

            <div className="hidden lg:flex lg:col-span-3 flex-wrap gap-2 overflow-hidden">
                {genres.slice(0, 2).map((genre, index) => (
                    <span
                        key={index}
                        className="px-2 py-1 bg-blue-50 text-blue-600 border border-blue-100 rounded text-xs font-medium whitespace-nowrap"
                    >
                        {genre}
                    </span>
                ))}
            </div>

            <div className="col-span-3 md:col-span-2 flex justify-end md:justify-center">
                <span className="px-2 md:px-2 py-1 bg-orange-50 text-orange-600 border border-orange-200 rounded text-xs font-medium whitespace-nowrap">
                    {schedule}
                </span>
            </div>

            <div className="hidden xl:flex xl:col-span-1 justify-center">
                <span className={`px-2 py-1 border rounded text-xs ${statusStyles} font-medium whitespace-nowrap`}>
                    {status}
                </span>
            </div>

            <div className="hidden 2xl:block 2xl:col-span-2 text-right text-gray-500 font-medium whitespace-nowrap">
                {createdAt}
            </div>
        </div>
    );
};

export default MovieListItem;