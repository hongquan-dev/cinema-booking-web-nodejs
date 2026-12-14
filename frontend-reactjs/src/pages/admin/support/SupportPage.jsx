import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, Headset, Menu } from 'lucide-react';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import SupportThread from '../../../components/common/SupportThread';
import useAdminSidebar from '../../../hooks/useAdminSidebar';
import useSupportData from '../../../hooks/useSupportData';
import { adminSupport } from '../../../services/supportApi';
import { badgeText, customerName, formatMessageTime, messagePreview } from '../../../utils/supportMessages';

const LIST_STEP = 50;

const ConversationItem = ({ conversation, isSelected, onClick }) => {
    const { customer, lastMessage, unreadCount } = conversation;
    const name = customerName(customer);
    // the open conversation is being read: no badge while "mark as read" is on its way
    const badge = isSelected ? '' : badgeText(unreadCount);
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={isSelected}
            className={`w-full flex items-center gap-3 px-4 py-3 text-left border-b border-gray-100 transition-colors cursor-pointer ${isSelected ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
        >
            <div className="w-10 h-10 shrink-0 rounded-full bg-[#3077fe] text-white font-semibold flex items-center justify-center">
                {name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-sm text-gray-800 ${badge ? 'font-bold' : 'font-medium'}`}>{name}</span>
                    <span className="shrink-0 text-[11px] text-gray-500">{formatMessageTime(lastMessage?.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-xs ${badge ? 'text-gray-800 font-semibold' : 'text-gray-500'}`}>
                        {lastMessage?.senderRole === 'ADMIN' && 'Nhân viên: '}{messagePreview(lastMessage)}
                    </span>
                    {badge && (
                        <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center">{badge}</span>
                    )}
                </div>
            </div>
        </button>
    );
};

const ConversationThread = ({ conversationId }) => {
    const channel = useMemo(() => ({
        stream: adminSupport.stream,
        conversationId,
        getMessages: (before) => adminSupport.getMessages(conversationId, before),
        sendMessage: (content) => adminSupport.sendMessage(conversationId, content),
        sendImage: (file, content) => adminSupport.sendImage(conversationId, file, content),
        getImage: adminSupport.getImage,
        markRead: (lastMessageId) => adminSupport.markRead(conversationId, lastMessageId),
    }), [conversationId]);
    return <SupportThread channel={channel} self="ADMIN" theme="light" emptyText="Chưa có tin nhắn" />;
};

export default function SupportPage() {
    const navigate = useNavigate();
    const { id: selectedId } = useParams();
    const [isSidebarOpen, setIsSidebarOpen] = useAdminSidebar();

    const [limit, setLimit] = useState(LIST_STEP);
    const fetchConversations = useCallback(() => adminSupport.getConversations(limit), [limit]);
    const { data, failed } = useSupportData(fetchConversations, adminSupport.stream);
    const conversations = data?.conversations ?? [];
    const selected = conversations.find((c) => c.id === selectedId);

    return (
        <div className="h-dvh flex flex-col overflow-hidden font-sans">
            <div className="w-full sticky top-0 z-60"><HeaderAdmin /></div>
            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}
                <aside className={`
                        bg-[#031428] text-white transition-all duration-300 ease-in-out
                        ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'}
                        fixed top-16 bottom-0 left-0 md:top-auto md:bottom-auto md:left-auto md:relative z-50 overflow-y-auto flex-none
                    `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 min-w-0 flex flex-col overflow-hidden px-3.5 pb-3.5">
                    <div className="h-11 flex-none flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} aria-label="Ẩn hoặc hiện menu" className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={['Chăm sóc khách hàng']} icon={Headset} />
                    </div>

                    <div className="flex-1 min-h-0 flex bg-white rounded-md overflow-hidden">
                        {/* Conversations (on a phone: hidden while one is open) */}
                        <section aria-label="Danh sách hội thoại" className={`${selectedId ? 'hidden md:flex' : 'flex'} w-full md:w-80 flex-none flex-col border-r border-gray-200`}>
                            <h2 className="flex-none px-4 py-3 text-sm font-bold text-gray-800 border-b border-gray-200">Tin nhắn của khách</h2>
                            <div className="flex-1 overflow-y-auto">
                                {failed && <p role="alert" className="px-4 py-3 text-sm text-red-600">Không tải được danh sách hội thoại, đang thử lại.</p>}
                                {data && conversations.length === 0 && (
                                    <p className="p-6 text-center text-sm text-gray-500">Chưa có khách nào nhắn tin.</p>
                                )}
                                {conversations.map((conversation) => (
                                    <ConversationItem
                                        key={conversation.id}
                                        conversation={conversation}
                                        isSelected={conversation.id === selectedId}
                                        onClick={() => navigate(`/admin/support/${conversation.id}`)}
                                    />
                                ))}
                                {data?.hasMore && (
                                    <button type="button" onClick={() => setLimit((n) => n + LIST_STEP)} className="w-full py-3 text-sm text-[#3077fe] hover:underline cursor-pointer">
                                        Xem thêm hội thoại
                                    </button>
                                )}
                            </div>
                        </section>

                        {selectedId ? (
                            <section aria-label="Nội dung hội thoại" className="flex-1 min-w-0 flex flex-col bg-[#f7f8fa]">
                                <div className="flex-none flex items-center gap-2 px-4 py-2.5 bg-white border-b border-gray-200 min-h-12">
                                    <button type="button" onClick={() => navigate('/admin/support')} aria-label="Về danh sách" className="md:hidden p-1 -ml-1 text-gray-600 cursor-pointer">
                                        <ArrowLeft size={20} />
                                    </button>
                                    {selected && (
                                        <div className="min-w-0">
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/admin/users/info/${selected.customer.id}`)}
                                                title="Xem thông tin khách hàng"
                                                className="block max-w-full truncate text-sm font-bold text-gray-800 hover:text-[#3077fe] cursor-pointer"
                                            >
                                                {customerName(selected.customer)}
                                            </button>
                                            <p className="truncate text-xs text-gray-500">@{selected.customer.username}</p>
                                        </div>
                                    )}
                                </div>
                                <ConversationThread key={selectedId} conversationId={selectedId} />
                            </section>
                        ) : (
                            <div className="hidden md:flex flex-1 flex-col items-center justify-center gap-3 text-gray-400 bg-[#f7f8fa]">
                                <Headset size={40} />
                                <p className="text-sm text-gray-500">Chọn một hội thoại để trả lời khách</p>
                            </div>
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}
