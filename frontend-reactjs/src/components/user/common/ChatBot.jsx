import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { IoClose, IoSend, IoExpand, IoContract } from 'react-icons/io5';
import chatBotApi from '../../../services/chatBotApi';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { createChatUrlTransform, parseAllowedHosts } from '../../../utils/safeUrl';

// OWASP A05-7: chatbot answers come from an LLM and are untrusted. No raw HTML (skipHtml, no rehype-raw), no
// images, and links limited to http(s) (optionally to VITE_CHAT_LINK_HOSTS); a filtered link is shown as text.
const chatUrlTransform = createChatUrlTransform(parseAllowedHosts(import.meta.env.VITE_CHAT_LINK_HOSTS));
const MARKDOWN_COMPONENTS = {
    // eslint-disable-next-line no-unused-vars
    a: ({ node, href, children }) => href
        ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-400 hover:underline">{children}</a>
        : <span>{children}</span>,
};

const ChatBot = () => {
    const [isOpen, setIsOpen] = useState(false);
    const chatRef = useRef(null);
    const scrollRef = useRef(null);
    const location = useLocation();
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isTyping, setIsTyping] = useState(false);
    const [inputText, setInputText] = useState("");
    const [isExpanded, setIsExpanded] = useState(false);
    const [limit, setLimit] = useState(10);
    const [hasMore, setHasMore] = useState(true);
    const [fetchingMore, setFetchingMore] = useState(false);
    const shouldScrollToBottom = useRef(true);

    const userId = localStorage.getItem('userId');
    const storedName = localStorage.getItem('fullName');
    const userName = localStorage.getItem('username');
    const fullName = (storedName && storedName !== "null" && storedName.trim() !== '') ? storedName : userName;

    // Fetch chat history from API
    const fetchHistory = async (currentLimit, isLoadMore = false) => {
        if (!userId) {
            setMessages([{ role: 'bot', text: 'Vui lòng đăng nhập để sử dụng tính năng trợ lý ảo!' }]);
            return;
        }

        if (isLoadMore) {
            setFetchingMore(true);
            shouldScrollToBottom.current = false;
        } else {
            setLoading(true);
            shouldScrollToBottom.current = true;
        }

        try {
            const res = await chatBotApi.getChatHistory(currentLimit);
            if (res && res.messages) {
                const formattedMessages = res.messages.map(msg => ({
                    role: msg.role === 'model' ? 'bot' : msg.role,
                    text: msg.content
                }));

                if (formattedMessages.length < currentLimit) {
                    setHasMore(false);
                }

                const prevScrollHeight = scrollRef.current?.scrollHeight || 0;
                const prevScrollTop = scrollRef.current?.scrollTop || 0;

                setMessages(formattedMessages.length > 0 ? formattedMessages : [{ role: 'bot', text: `Chào ${fullName}! Tôi có thể giúp gì cho bạn hôm nay?` }]);

                // Restore scroll position after loading more
                if (isLoadMore && scrollRef.current) {
                    requestAnimationFrame(() => {
                        if (scrollRef.current) {
                            const newScrollHeight = scrollRef.current.scrollHeight;
                            scrollRef.current.scrollTop = newScrollHeight - prevScrollHeight + prevScrollTop;
                        }
                    });
                }
            }
        } catch (error) {
            console.error("Error fetching chat history:", error);
            if (!isLoadMore) {
                setMessages([{ role: 'bot', text: 'Đã có lỗi xảy ra khi tải lịch sử. Vui lòng thử lại sau!' }]);
            }
        } finally {
            setLoading(false);
            setFetchingMore(false);
        }
    };

    const handleScroll = () => {
        if (scrollRef.current && scrollRef.current.scrollTop === 0 && hasMore && !loading && !fetchingMore) {
            const newLimit = limit + 10;
            setLimit(newLimit);
            fetchHistory(newLimit, true);
        }
    };

    const handleSendMessage = async () => {
        if (!inputText.trim() || !userId || isTyping) return;

        const userMessage = inputText.trim();
        setInputText("");
        shouldScrollToBottom.current = true;

        // Add user message locally
        setMessages(prev => [...prev, { role: 'user', text: userMessage }]);

        setIsTyping(true);
        try {
            const res = await chatBotApi.askChatbot(userMessage);
            if (res && res.reply) {
                setMessages(prev => [...prev, { role: 'bot', text: res.reply }]);
            }
        } catch (error) {
            console.error("Error sending message:", error);
            setMessages(prev => [...prev, { role: 'bot', text: 'Xin lỗi, tôi gặp trục trặc kỹ thuật. Vui lòng thử lại sau!' }]);
        } finally {
            setIsTyping(false);
        }
    };

    // Initial fetch when open
    useEffect(() => {
        if (isOpen) {
            setLimit(10);
            setHasMore(true);
            shouldScrollToBottom.current = true;
            fetchHistory(10);
        }
    }, [isOpen]);

    // Auto scroll to bottom only on NEW messages or initial load, NOT on load more
    useEffect(() => {
        if (shouldScrollToBottom.current && scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isTyping]);

    // Only show on client routes (not starting with /admin, /login, /signup)
    const isClientRoute = !location.pathname.startsWith('/admin') &&
        !location.pathname.startsWith('/login') &&
        !location.pathname.startsWith('/signup');
    // Trang chọn ghế có thanh "Tiếp tục" dính đáy màn hình trên điện thoại: nút chat nằm cao hơn để không che nó
    const isBookingRoute = location.pathname.startsWith('/booking/');

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (chatRef.current && !chatRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        } else {
            document.removeEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    if (!isClientRoute) return null;

    return (
        <>
            {/* Backdrop Overlay */}
            {isOpen && (
                <div
                    // className="fixed inset-0 bg-black/20 backdrop-blur-[2px] z-[9998] transition-all duration-500 animate-in fade-in"
                    className="fixed inset-0 z-[9998] transition-all duration-500 animate-in fade-in"
                    onClick={() => setIsOpen(false)}
                />
            )}

            <div className={`fixed right-4 md:bottom-8 md:right-6 z-[9999] ${isBookingRoute ? 'bottom-24' : 'bottom-5'}`} ref={chatRef}>
                {/* Chat Window */}
                {isOpen && (
                    <div className={`
                        ${isExpanded
                            ? 'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[95vw] h-[95dvh] max-w-[1300px] z-[10000]'
                            : `fixed inset-x-3 top-[max(1rem,calc(100dvh-640px))] ${isBookingRoute ? 'bottom-40' : 'bottom-20'} sm:inset-x-auto sm:top-auto sm:absolute sm:bottom-18 sm:right-0 md:bottom-0 md:right-20 sm:w-[380px] md:w-[450px] sm:h-[550px] md:h-[600px]`
                        } 
                        bg-[#111827]/90 backdrop-blur-xl border border-white/10 rounded-[15px] shadow-2xl flex flex-col overflow-hidden chat-window-animation origin-bottom-right transition-all duration-300
                    `}>
                        {/* Header */}
                        <div className="py-3 px-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-blue-600/20 to-purple-600/20">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-blue-400 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg">
                                    <ChatBotIcon size={28} className="text-white" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="font-bold text-white text-sm sm:text-base truncate">Trợ lý ảo Nation Cinema Center</h3>
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse shadow-[0_0_8px_#22c55e]"></span>
                                        <span className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Trực tuyến</span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <button
                                    onClick={() => setIsExpanded(!isExpanded)}
                                    className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white cursor-pointer"
                                    title={isExpanded ? "Thu nhỏ" : "Phóng to"}
                                >
                                    {isExpanded ? <IoContract size={18} /> : <IoExpand size={18} />}
                                </button>
                                <button
                                    onClick={() => setIsOpen(false)}
                                    className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white cursor-pointer"
                                >
                                    <IoClose size={22} />
                                </button>
                            </div>
                        </div>

                        {/* Chat Content */}
                        <div
                            ref={scrollRef}
                            onScroll={handleScroll}
                            className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-[url('/patterns/carbon-fibre.png')]"
                        >
                            {fetchingMore && (
                                <div className="flex justify-center py-2">
                                    <div className="w-5 h-5 border-2 border-blue-500/50 border-t-blue-500 rounded-full animate-spin"></div>
                                </div>
                            )}
                            {loading ? (
                                <div className="flex justify-center items-center h-full">
                                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                                </div>
                            ) : (
                                messages.map((msg, index) => (
                                    <div
                                        key={index}
                                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2 duration-300`}
                                    >
                                        <div className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-[13.5px] leading-relaxed shadow-sm ${msg.role === 'user'
                                            ? 'bg-blue-600 text-white rounded-br-none font-medium'
                                            : 'bg-white/10 text-gray-200 rounded-bl-none border border-white/5 backdrop-blur-sm markdown-content'
                                            }`}>
                                            {msg.role === 'user' ? (
                                                msg.text
                                            ) : (
                                                <ReactMarkdown
                                                    remarkPlugins={[remarkGfm, remarkBreaks]}
                                                    skipHtml
                                                    urlTransform={chatUrlTransform}
                                                    disallowedElements={['img']}
                                                    unwrapDisallowed
                                                    components={MARKDOWN_COMPONENTS}
                                                >
                                                    {msg.text}
                                                </ReactMarkdown>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                            {isTyping && (
                                <div className="flex justify-start animate-in fade-in slide-in-from-bottom-2 duration-300">
                                    <div className="bg-white/10 text-gray-400 px-4 py-2.5 rounded-2xl rounded-bl-none border border-white/5 backdrop-blur-sm flex items-center gap-1">
                                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                                        <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></span>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Footer / Input Area */}
                        <div className="py-3 px-3 bg-white/5 border-t border-white/10">
                            <div className="relative flex items-center gap-2">
                                <input
                                    type="text"
                                    value={inputText}
                                    onChange={(e) => setInputText(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                                    disabled={!userId || isTyping}
                                    placeholder={userId ? (isTyping ? "Đang trả lời..." : "Hỏi tôi bất cứ điều gì...") : "Vui lòng đăng nhập để hỏi..."}
                                    className={`flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500/50 transition-all ${(!userId || isTyping) && 'opacity-50 cursor-not-allowed'}`}
                                />
                                <button
                                    onClick={handleSendMessage}
                                    disabled={!userId || isTyping || !inputText.trim()}
                                    className={`p-2.5 bg-blue-600 text-white rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-600/20 ${userId && !isTyping && inputText.trim() ? 'hover:bg-blue-500 cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                                >
                                    <IoSend size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Floating Button */}
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className={`w-12 h-12 cursor-pointer rounded-full flex items-center justify-center transition-all duration-500 shadow-[0_8px_32px_rgba(59,130,246,0.3)] hover:shadow-[0_8px_40px_rgba(59,130,246,0.5)] active:scale-90 group ${isOpen
                        ? 'bg-white text-gray-900 rotate-90'
                        : 'bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 text-white'
                        }`}
                >
                    {isOpen ? (
                        <IoClose size={28} />
                    ) : (
                        <div className="group-hover:scale-110 transition-transform duration-300">
                            <ChatBotIcon size={30} />
                        </div>
                    )}
                </button>

                <style>{`
                @keyframes slideInUp {
                    from {
                        opacity: 0;
                        transform: scale(0.9) translateY(20px);
                    }
                    to {
                        opacity: 1;
                        transform: scale(1) translateY(0);
                    }
                }
                .chat-window-animation {
                    animation: slideInUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
                }
                .custom-scrollbar {
                    scrollbar-width: thin;
                    scrollbar-color: #dc2626 transparent;
                }
                .custom-scrollbar::-webkit-scrollbar {
                    width: 3px !important;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: transparent !important;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background: #dc2626 !important;
                    border-radius: 10px !important;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: #ef4444 !important;
                }

                @keyframes intense-bounce {
                    0%, 100% {
                        transform: translateY(0);
                    }
                    50% {
                        transform: translateY(-25px);
                    }
                }
                .animate-intense-bounce {
                    animation: intense-bounce 0.5s infinite ease-in-out;
                }
                
                /* Markdown Styling */
                .markdown-content p {
                    margin-bottom: 0.75rem;
                }
                .markdown-content p:last-child {
                    margin-bottom: 0;
                }
                .markdown-content strong {
                    color: white;
                    font-weight: 600;
                }
                .markdown-content ul, .markdown-content ol {
                    margin-bottom: 0.75rem;
                    padding-left: 1.25rem;
                }
                .markdown-content li {
                    margin-bottom: 0.25rem;
                }
                .markdown-content ul {
                    list-style-type: disc;
                }
                .markdown-content ol {
                    list-style-type: decimal;
                }
                .markdown-content code {
                    background: rgba(255, 255, 255, 0.1);
                    padding: 0.2rem 0.4rem;
                    border-radius: 4px;
                    font-family: monospace;
                    font-size: 0.9em;
                }
                .markdown-content pre {
                    background: rgba(0, 0, 0, 0.3);
                    padding: 1rem;
                    border-radius: 8px;
                    overflow-x: auto;
                    margin-bottom: 0.75rem;
                }
                .markdown-content pre code {
                    background: transparent;
                    padding: 0;
                }
                .markdown-content table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-bottom: 0.75rem;
                    font-size: 0.9em;
                }
                .markdown-content th, .markdown-content td {
                    border: 1px border-white/10;
                    padding: 0.5rem;
                    text-align: left;
                }
                .markdown-content th {
                    background: rgba(255, 255, 255, 0.05);
                }
                .markdown-content blockquote {
                    border-left: 3px solid rgba(255, 255, 255, 0.2);
                    padding-left: 1rem;
                    font-style: italic;
                    margin-bottom: 0.75rem;
                    color: rgba(255, 255, 255, 0.7);
                }
            `}</style>
            </div>
        </>
    );
};

const ChatBotIcon = ({ size = 24, className = "" }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
    >
        <path
            d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"
            fill="currentColor"
        />
        <path
            d="M19 3L20 5.5L22.5 6.5L20 7.5L19 10L18 7.5L15.5 6.5L18 5.5L19 3Z"
            fill="currentColor"
            fillOpacity="0.6"
        />
    </svg>
);

const ZaloIcon = ({ size = 24, className = "" }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
    >
        <path d="M20.217 11.233c.483.217.783.7.783 1.217 0 .517-.3 1-.783 1.217l-5.617 2.517v3.05c0 .767-.617 1.383-1.383 1.383h-3.234c-.766 0-1.383-.616-1.383-1.383v-3.05l-5.617-2.517c-.483-.217-.783-.7-.783-1.217 0-.517.3-1 .783-1.217l5.617-2.517v-3.05c0-.767.617-1.383 1.383-1.383h3.234c.766 0 1.383.616 1.383 1.383v3.05l5.617 2.517zM12 1.25C6.063 1.25 1.25 6.063 1.25 12S6.063 22.75 12 22.75 22.75 17.937 22.75 12 17.937 1.25 12 1.25zM17.5 12c0 .283-.167.533-.417.65l-4.666 2.083v2.267h-1.834v-2.267l-4.666-2.083c-.25-.117-.417-.367-.417-.65s.167-.533.417-.65l4.666-2.083V7h1.834v2.267l4.666 2.083c.25.117.417.367.417.65z" />
    </svg>
);

export default ChatBot;
