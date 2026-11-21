export const UserRole = {
    ADMIN: 'ROLE_ADMIN',
    USER: 'ROLE_USER'
};

export const UserRoleLabels = {
    [UserRole.ADMIN]: 'Admin',
    [UserRole.USER]: 'User'
};

export const UserStatus = {
    VERIFIED: true,
    UNVERIFIED: false
};

export const UserStatusLabels = {
    [UserStatus.VERIFIED]: 'Xác thực',
    [UserStatus.UNVERIFIED]: 'Chưa xác thực'
};
