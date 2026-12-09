import { X } from 'lucide-react';
import bgAuth from '../../assets/background_auth.jpg';
import logo from '../../assets/NCC_Logo.jpg';

// Input style shared by the login / sign-up forms (brand red focus, matching the dark site theme)
export const authInputClass =
    'w-full bg-[#060b11]/80 border border-white/10 rounded-lg px-4 py-3 text-white placeholder:text-gray-500 ' +
    'focus:outline-none focus:border-[#f34444] focus:ring-2 focus:ring-[#f34444]/25 transition-all';

// Primary button shared by the login / sign-up forms
export const authSubmitClass =
    'w-full bg-linear-to-r from-[#e51932] to-[#f34444] hover:brightness-110 text-white font-semibold py-3 px-4 ' +
    'rounded-full transition-all transform active:scale-[0.98] shadow-[0_10px_30px_-10px_rgba(243,68,68,0.7)] cursor-pointer';

/**
 * Full-screen frame of the login / sign-up pages: the dark cinema hall (seats photo kept sharp and fading into the
 * site background), a soft red "projector" light from the top, and a card in the site's dark + red style.
 */
const AuthLayout = ({ title, subtitle, onClose, maxWidthClass = 'max-w-112.5', children }) => (
    <div className="relative min-h-screen overflow-hidden bg-[#060b11] text-white flex items-center justify-center p-4 py-10">
        {/* Cinema seats, sharp, anchored to the bottom */}
        <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-bottom bg-no-repeat"
            style={{ backgroundImage: `url(${bgAuth})` }}
        />
        {/* Fade the photo into the site background (dark at the top, seats visible at the bottom) */}
        <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to bottom, #060b11 0%, rgba(6,11,17,0.85) 35%, rgba(6,11,17,0.45) 75%, rgba(6,11,17,0.65) 100%)' }}
        />
        {/* Projector light from the top centre */}
        <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ background: 'radial-gradient(ellipse 60% 55% at 50% -5%, rgba(243,68,68,0.28) 0%, rgba(243,68,68,0.08) 45%, transparent 75%)' }}
        />
        {/* Vignette */}
        <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ background: 'radial-gradient(ellipse at center, transparent 50%, rgba(6,11,17,0.9) 100%)' }}
        />

        {/* Card */}
        <div
            className={`relative z-10 w-full ${maxWidthClass} rounded-2xl border border-white/10 bg-[#0d141c]/85 backdrop-blur-xl p-6 md:p-8 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9),0_0_70px_-20px_rgba(243,68,68,0.45)]`}
        >
            {/* Red accent line on the top edge */}
            <div
                aria-hidden="true"
                className="absolute inset-x-10 top-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, #f34444, transparent)' }}
            />

            <button
                type="button"
                aria-label="Đóng"
                className="absolute top-5 right-5 text-gray-400 hover:text-white transition-colors cursor-pointer rounded-full p-1 hover:bg-white/5"
                onClick={onClose}
            >
                <X size={20} />
            </button>

            {/* Brand, same as the site header */}
            <div className="flex items-center gap-2 mb-6">
                <div className="w-12 h-8 bg-white rounded-sm flex items-center justify-center overflow-hidden">
                    <img src={logo} alt="National Cinema Center" className="w-full h-full object-contain rounded-sm" />
                </div>
                <div className="leading-tight uppercase font-semibold text-[10px] text-gray-200">
                    <p>National</p>
                    <p>Cinema</p>
                    <p>Center</p>
                </div>
            </div>

            <h2 className="text-xl md:text-2xl font-semibold">{title}</h2>
            {subtitle && <p className="text-sm text-gray-400 mt-1">{subtitle}</p>}

            <div className="mt-6">{children}</div>
        </div>
    </div>
);

export default AuthLayout;
