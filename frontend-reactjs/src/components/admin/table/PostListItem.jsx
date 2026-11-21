import { PostStatus, PostCategoryLabels, PostStatusLabels } from '../../../enums/postEnum';

const PostListItem = ({
    onClick,
    title,
    description,
    category,
    status,
    createdAt
}) => {
    const statusStyles = {
        [PostStatus.PUBLISHED]: "bg-green-50 text-green-600 border-green-200",
        [PostStatus.DRAFT]: "bg-gray-50 text-gray-600 border-gray-200",
        [PostStatus.HIDDEN]: "bg-red-50 text-red-600 border-red-200"
    };

    return (
        <div onClick={onClick} className="cursor-pointer w-full grid grid-cols-12 gap-2 md:gap-4 items-center bg-white p-3 md:p-4 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-xs md:text-sm overflow-hidden">

            <div className="col-span-7 md:col-span-4 lg:col-span-3 font-medium text-blue-500 truncate hover:underline lowercase first-letter:uppercase">
                {title}
            </div>

            <div className="hidden lg:block lg:col-span-3 text-gray-500 font-medium truncate pr-10">
                {description || "Không có mô tả"}
            </div>

            <div className="hidden md:flex md:col-span-3 lg:col-span-3 justify-start md:justify-start">
                <span className="px-2 py-1 bg-blue-50 text-blue-600 border border-blue-100 rounded text-xs md:text-sm font-medium whitespace-nowrap">
                    {PostCategoryLabels[category] || category}
                </span>
            </div>

            <div className="col-span-5 md:col-span-2 flex justify-end md:justify-start">
                <span className={`px-2 md:px-2 py-1 border rounded text-xs md:text-sm font-medium whitespace-nowrap ${statusStyles[status] || statusStyles[PostStatus.DRAFT]}`}>
                    {PostStatusLabels[status] || status}
                </span>
            </div>

            <div className="hidden xl:block xl:col-span-1 text-right text-gray-500 font-medium whitespace-nowrap">
                {createdAt}
            </div>
        </div>
    );
};

export default PostListItem;