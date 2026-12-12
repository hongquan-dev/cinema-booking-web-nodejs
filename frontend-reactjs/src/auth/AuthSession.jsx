// Route guards and session bootstrap component (OWASP A01-10)
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { bootstrapSession, useSession } from './session';
import { decideAccess } from './authLogic';

export function SessionBootstrap() {
    useEffect(() => {
        bootstrapSession();
    }, []);
    return null;
}

function SessionLoading() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-[#10141b] text-white" role="status" aria-live="polite">
            <div className="w-8 h-8 border-4 border-white/30 border-t-white rounded-full animate-spin" />
            <span className="sr-only">Đang tải phiên đăng nhập...</span>
        </div>
    );
}

function Guard({ requiredRole, children }) {
    const session = useSession();
    const location = useLocation();
    const decision = decideAccess(session, requiredRole);
    if (decision === 'loading') return <SessionLoading />;
    // the query string is kept (e.g. /checkin?t=<token> opened from a QR code before logging in)
    if (decision === 'login') return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
    if (decision === 'home') return <Navigate to="/homepage" replace />;
    return children;
}

export function RequireAuth({ children }) {
    return <Guard>{children}</Guard>;
}

export function RequireRole({ role, children }) {
    return <Guard requiredRole={role}>{children}</Guard>;
}
