import { useEffect, useState } from 'react';
import { IoClose } from "react-icons/io5";

const ContentModal = ({ title, message, onClose }) => {
    const [isAnimate, setIsAnimate] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setIsAnimate(true), 10);
        return () => clearTimeout(timer);
    }, []);

    const handleClose = () => {
        setIsAnimate(false);
        setTimeout(onClose, 300);
    };

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget) {
            handleClose();
        }
    };

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 transition-opacity duration-300 ease-out ${isAnimate ? 'opacity-100' : 'opacity-0'
                }`}
            onClick={handleBackdropClick}
        >
            <div
                className={`relative w-full max-w-2xl bg-[#020817] border border-gray-800 rounded-lg shadow-2xl overflow-hidden p-6
                transition-all duration-300 ease-out origin-center
                ${isAnimate
                        ? 'opacity-100 scale-100 translate-y-0 visible'
                        : 'opacity-0 scale-95 -translate-y-2 invisible'}
                `}
            >

                {/* Header */}
                <div className="flex items-center justify-between mb-5">
                    <h2 className="text-[18px] font-semibold text-white tracking-tight">
                        {title}
                    </h2>
                    <button
                        onClick={handleClose}
                        className="absolute top-4 right-4 rounded-lg border-2 border-gray-800 text-gray-400 hover:text-white hover:bg-gray-800 transition-colors cursor-pointer"
                    >
                        <IoClose className='size-5' />
                    </button>
                </div>

                {/* Body Content */}
                <div className="">
                    <div className="leading-relaxed text-[14px] md:text-[16px] space-y-4">
                        {message?.split('\n').map((paragraph, index) => (
                            <p key={index}>{paragraph}</p>
                        ))}
                    </div>
                </div>

            </div>
        </div>
    );
};

export default ContentModal;