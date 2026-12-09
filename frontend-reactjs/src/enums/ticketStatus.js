export const TicketStatus = {
    PENDING: 'PENDING',
    BOOKED: 'BOOKED',
    CANCELLED: 'CANCELLED',
    EXPIRED: 'EXPIRED'
};

export const TicketStatusLabels = {
    [TicketStatus.PENDING]: 'Chờ thanh toán',
    [TicketStatus.BOOKED]: 'Đã đặt',
    [TicketStatus.CANCELLED]: 'Đã hủy',
    [TicketStatus.EXPIRED]: 'Hết hạn thanh toán'
};