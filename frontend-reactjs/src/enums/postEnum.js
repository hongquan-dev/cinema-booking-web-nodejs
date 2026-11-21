export const PostCategory = {
    NEWS: 'NEWS',
    PROMOTION: 'PROMOTION',
    FESTIVAL: 'FESTIVAL',
    ANNOUNCEMENT: 'ANNOUNCEMENT',
    // TEST: 'TEST'
};

export const PostStatus = {
    DRAFT: 'DRAFT',
    PUBLISHED: 'PUBLISHED',
    HIDDEN: 'HIDDEN'
};

export const PostCategoryLabels = {
    [PostCategory.NEWS]: 'Tin tức',
    [PostCategory.PROMOTION]: 'Khuyến mãi',
    [PostCategory.FESTIVAL]: 'Liên hoan phim',
    [PostCategory.ANNOUNCEMENT]: 'Thông báo',
    // [PostCategory.TEST]: 'Test'
};

export const PostStatusLabels = {
    [PostStatus.DRAFT]: 'Bản nháp',
    [PostStatus.PUBLISHED]: 'Công khai',
    [PostStatus.HIDDEN]: 'Đã ẩn'
};