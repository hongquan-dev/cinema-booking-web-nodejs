import { UserRole, UserRoleLabels, UserStatus, UserStatusLabels } from '../../../enums/userEnum';

const UserListItem = ({
    onClick,
    fullName,
    email,
    phoneNumber,
    role,
    status,
    createdAt
}) => {

    const roleStyles = role === UserRole.ADMIN
        ? "bg-purple-50 text-purple-600 border-purple-200"
        : "bg-blue-50 text-blue-600 border-blue-200";

    const statusStyles = status === UserStatus.VERIFIED
        ? "bg-green-50 text-green-600 border-green-200"
        : "bg-orange-50 text-orange-600 border-orange-200";

    return (
        <div onClick={onClick} className="cursor-pointer w-full grid grid-cols-12 gap-2 md:gap-4 items-center bg-white p-4 border-b border-gray-100 hover:bg-gray-50 transition-all duration-300 text-xs md:text-sm overflow-hidden">

            <div className="col-span-6 md:col-span-4 lg:col-span-3 font-medium text-blue-500 truncate cursor-pointer hover:underline transition-all">
                {fullName}
            </div>

            <div className="hidden md:block md:col-span-4 lg:col-span-3 xl:col-span-2 text-gray-600 truncate">
                {email}
            </div>

            <div className="hidden lg:block lg:col-span-3 xl:col-span-2 text-gray-600 truncate">
                {phoneNumber}
            </div>

            <div className="col-span-3 md:col-span-2 lg:col-span-1 flex justify-end lg:justify-center">
                <span className={`px-2 py-1 border rounded text-xs font-medium whitespace-nowrap ${statusStyles}`}>
                    {UserStatusLabels[status] || status}
                </span>
            </div>

            <div className="col-span-3 md:col-span-2 flex justify-end lg:justify-center">
                <span className={`px-2 py-1 border rounded text-xs font-medium whitespace-nowrap ${roleStyles}`}>
                    {UserRoleLabels[role] || role}
                </span>
            </div>

            <div className="hidden xl:block xl:col-span-2 text-right text-gray-500 font-medium whitespace-nowrap">
                {createdAt}
            </div>

        </div>
    );
};

export default UserListItem;
