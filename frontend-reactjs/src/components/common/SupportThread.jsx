import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ImagePlus, SendHorizontal, X } from 'lucide-react';
import SupportImage from './SupportImage';
import {
    formatMessageTime, lastIncomingId, mergeLatestPage, mergeMessages, SUPPORT_IMAGE_TYPES, SUPPORT_MESSAGE_MAX, supportImageError,
} from '../../utils/supportMessages';
import { getErrorMessage } from '../../utils/errorMessage';

const THEMES = {
    // customer's chat box
    dark: {
        own: 'bg-[#e51932] text-white',
        other: 'bg-white/10 text-gray-100 border border-white/5',
        muted: 'text-gray-400',
        link: 'text-gray-300 hover:text-white',
        footer: 'border-white/10 bg-white/5',
        input: 'bg-white/5 border-white/10 text-white placeholder-gray-500 focus:border-[#e51932]',
        send: 'bg-[#e51932] hover:bg-[#c9152b]',
        error: 'text-red-400',
        spinner: 'border-white/20 border-t-white',
    },
    // admin page
    light: {
        own: 'bg-[#3077fe] text-white',
        other: 'bg-white text-gray-800 border border-gray-200',
        muted: 'text-gray-500',
        link: 'text-[#3077fe] hover:underline',
        footer: 'border-gray-200 bg-white',
        input: 'bg-white border-gray-300 text-gray-800 placeholder-gray-400 focus:border-[#3077fe]',
        send: 'bg-[#3077fe] hover:bg-[#1f63e0]',
        error: 'text-red-600',
        spinner: 'border-gray-200 border-t-[#3077fe]',
    },
};

/** Distance (px) from the bottom under which the list keeps following new messages. */
const FOLLOW_DISTANCE = 80;

/**
 * Messages + input of one customer care conversation, for either side.
 * @param channel stable object { stream, conversationId (admin only), getMessages(before), sendMessage(content),
 *                sendImage(file, content), getImage(messageId), markRead(id) }; use a `key` to switch to another conversation
 * @param self    "USER" | "ADMIN": whose messages are on the right
 * @param greeting shown as the other side's first message. Display only, never stored: opening the chat without
 *                writing anything must not create a conversation in the admins' list.
 * @param emptyText shown instead when there is neither a message nor a greeting
 */
export default function SupportThread({ channel, self, theme = 'dark', greeting, emptyText }) {
    const style = THEMES[theme];
    const [page, setPage] = useState({ messages: [], hasMore: false });
    const [status, setStatus] = useState('loading'); // loading | ready | error (nothing could be loaded)
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [text, setText] = useState('');
    const [image, setImage] = useState(null); // picture waiting to be sent: { file, url (preview) }
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');

    const listRef = useRef(null);
    const inputRef = useRef(null);
    const fileRef = useRef(null);
    const followRef = useRef(true); // the reader is at the bottom
    const heightBeforeOlderRef = useRef(null); // scrollHeight before older messages are put on top
    const markedRef = useRef(0);

    const { messages, hasMore } = page;

    const loadLatest = useCallback(() => channel.getMessages().then(
        (latest) => {
            setPage((prev) => mergeLatestPage(prev, latest));
            setStatus('ready');
        },
        () => setStatus((prev) => (prev === 'ready' ? prev : 'error')),
    ), [channel]);

    useEffect(() => {
        loadLatest();
        return channel.stream.subscribe(({ type, data }) => {
            if (type === 'open') loadLatest(); // messages sent while disconnected
            else if (type === 'message' && (!channel.conversationId || channel.conversationId === data.conversationId)) {
                setPage((prev) => ({ ...prev, messages: mergeMessages(prev.messages, [data.message]) }));
            }
        });
    }, [channel, loadLatest]);

    useLayoutEffect(() => {
        const list = listRef.current;
        if (!list) return;
        if (heightBeforeOlderRef.current !== null) {
            list.scrollTop += list.scrollHeight - heightBeforeOlderRef.current;
            heightBeforeOlderRef.current = null;
        } else if (followRef.current) {
            list.scrollTop = list.scrollHeight;
        }
    }, [messages, status]);

    // box enlarged / reduced, phone keyboard opened: stay on the last message
    useEffect(() => {
        const list = listRef.current;
        const observer = new ResizeObserver(() => {
            if (followRef.current) list.scrollTop = list.scrollHeight;
        });
        observer.observe(list);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const id = lastIncomingId(messages, self);
        if (id <= markedRef.current || document.visibilityState !== 'visible') return;
        const previous = markedRef.current;
        markedRef.current = id;
        channel.markRead(id).catch(() => {
            markedRef.current = previous; // tried again with the next message / reconnection
        });
    }, [messages, self, channel]);

    // frees the preview when the picture is sent, replaced or removed, and when the chat is closed
    useEffect(() => () => {
        if (image) URL.revokeObjectURL(image.url);
    }, [image]);

    const pickImage = (file) => {
        const problem = supportImageError(file);
        setError(problem ?? '');
        if (!problem) setImage({ file, url: URL.createObjectURL(file) });
        inputRef.current?.focus();
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        e.target.value = ''; // choosing the same file again must fire "change" again
        if (file) pickImage(file);
    };

    const handlePaste = (e) => {
        const { files } = e.clipboardData;
        // Word, Excel... copy a picture of the text along with the text: the text is what is wanted then
        if (files.length === 0 || e.clipboardData.getData('text/plain')) return;
        e.preventDefault();
        pickImage(files[0]);
    };

    const handleScroll = () => {
        const list = listRef.current;
        followRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < FOLLOW_DISTANCE;
    };

    const loadOlder = async () => {
        setLoadingOlder(true);
        try {
            const older = await channel.getMessages(messages[0].id);
            heightBeforeOlderRef.current = listRef.current?.scrollHeight ?? null;
            setPage((prev) => ({ messages: mergeMessages(prev.messages, older.messages), hasMore: older.hasMore }));
            setError('');
        } catch (e) {
            setError(getErrorMessage(e, 'Không tải được tin nhắn cũ hơn'));
        } finally {
            setLoadingOlder(false);
        }
    };

    const send = async () => {
        const content = text.trim();
        const file = image?.file;
        if ((!content && !file) || sending) return;
        setSending(true);
        setError('');
        setText(''); // now, not after the answer: the next message may already be being typed
        setImage(null);
        try {
            const { message } = await (file ? channel.sendImage(file, content) : channel.sendMessage(content));
            followRef.current = true;
            setPage((prev) => ({ ...prev, messages: mergeMessages(prev.messages, [message]) }));
        } catch (e) {
            setError(getErrorMessage(e, 'Chưa gửi được tin nhắn, vui lòng thử lại'));
            setText((typed) => [content, typed].filter(Boolean).join('\n'));
            if (file) setImage((picked) => picked ?? { file, url: URL.createObjectURL(file) });
        } finally {
            setSending(false);
            inputRef.current?.focus();
        }
    };

    const handleKeyDown = (e) => {
        // isComposing: Enter only confirms the word being typed by a Vietnamese input method
        if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
        e.preventDefault();
        send();
    };

    const canSend = (text.trim() !== '' || image !== null) && !sending;

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <div ref={listRef} onScroll={handleScroll} className="flex-1 overflow-y-auto p-4 space-y-3" role="log" aria-live="polite">
                {status === 'loading' && (
                    <div className="h-full flex items-center justify-center">
                        <div className={`w-6 h-6 border-2 rounded-full animate-spin ${style.spinner}`} />
                    </div>
                )}
                {status === 'error' && (
                    <div className={`h-full flex flex-col items-center justify-center gap-2 text-sm ${style.muted}`}>
                        <p>Không tải được tin nhắn.</p>
                        <button type="button" onClick={loadLatest} className={`cursor-pointer ${style.link}`}>Thử lại</button>
                    </div>
                )}
                {status === 'ready' && messages.length === 0 && !greeting && (
                    <p className={`h-full flex items-center justify-center text-center text-sm px-4 ${style.muted}`}>{emptyText}</p>
                )}
                {hasMore && (
                    <div className="text-center">
                        <button type="button" onClick={loadOlder} disabled={loadingOlder} className={`text-xs cursor-pointer disabled:opacity-50 ${style.link}`}>
                            {loadingOlder ? 'Đang tải...' : 'Xem tin nhắn cũ hơn'}
                        </button>
                    </div>
                )}
                {status === 'ready' && greeting && !hasMore && (
                    <div className="flex flex-col items-start">
                        <div className={`max-w-[80%] px-3.5 py-2 rounded-2xl rounded-bl-none text-sm leading-relaxed wrap-anywhere ${style.other}`}>{greeting}</div>
                    </div>
                )}
                {messages.map((message) => {
                    const own = message.senderRole === self;
                    return (
                        <div key={message.id} className={`flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                            {message.hasImage && <SupportImage messageId={message.id} load={channel.getImage} />}
                            {message.content && (
                                <div className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere ${message.hasImage ? 'mt-1' : ''} ${own ? `rounded-br-none ${style.own}` : `rounded-bl-none ${style.other}`}`}>
                                    {message.content}
                                </div>
                            )}
                            <span className={`mt-1 text-[11px] ${style.muted}`}>{formatMessageTime(message.createdAt)}</span>
                        </div>
                    );
                })}
            </div>

            <div className={`flex-none border-t p-3 ${style.footer}`}>
                {error && <p role="alert" className={`mb-2 text-xs ${style.error}`}>{error}</p>}
                {image && (
                    <div className="relative w-20 h-20 mb-2">
                        <img src={image.url} alt="Ảnh sắp gửi" className="w-full h-full object-cover rounded-lg" />
                        <button
                            type="button"
                            onClick={() => setImage(null)}
                            aria-label="Bỏ ảnh"
                            className="absolute -top-2 -right-2 p-1 rounded-full bg-gray-900 text-white border border-white/20 cursor-pointer"
                        >
                            <X size={12} />
                        </button>
                    </div>
                )}
                {sending && <p role="status" className={`mb-2 text-xs ${style.muted}`}>Đang gửi...</p>}
                <div className="flex items-end gap-2">
                    <input ref={fileRef} type="file" accept={SUPPORT_IMAGE_TYPES.join(',')} onChange={handleFileChange} className="hidden" />
                    <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        title="Gửi ảnh"
                        aria-label="Chọn ảnh để gửi"
                        className={`flex-none py-2.5 px-1 transition-colors cursor-pointer ${style.link}`}
                    >
                        <ImagePlus size={20} />
                    </button>
                    <textarea
                        ref={inputRef}
                        rows={1}
                        value={text}
                        maxLength={SUPPORT_MESSAGE_MAX}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        onPaste={handlePaste}
                        placeholder="Nhập tin nhắn..."
                        aria-label="Nội dung tin nhắn"
                        className={`flex-1 min-w-0 resize-none field-sizing-content max-h-28 border rounded-xl px-3.5 py-2.5 text-base sm:text-sm focus:outline-none transition-colors ${style.input}`}
                    />
                    <button
                        type="button"
                        onClick={send}
                        disabled={!canSend}
                        aria-label="Gửi"
                        className={`flex-none p-2.5 rounded-xl text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${style.send}`}
                    >
                        <SendHorizontal size={20} />
                    </button>
                </div>
            </div>
        </div>
    );
}
