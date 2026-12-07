import { Component } from 'react';
import { reportClientError } from '../../utils/clientErrorReporter';

/**
 * OWASP A10-12: a render error shows a fallback page instead of a blank screen.
 * Error details are only written to the console, never shown to the user.
 * OWASP A09-8: the error is also reported (pathname only, truncated, rate limited) to POST /api/client-errors.
 */
export default class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, info) {
        console.error('Unhandled render error', error, info?.componentStack);
        reportClientError(error, { component: info?.componentStack });
    }

    render() {
        if (!this.state.hasError) return this.props.children;
        return (
            <div className="min-h-screen bg-[#060b11] text-[#e5e7eb] flex items-center justify-center p-10 text-center">
                <div>
                    <p className="mb-4">Đã có lỗi xảy ra, vui lòng thử lại.</p>
                    <a href="/homepage" className="bg-red-600 px-4 py-2 rounded font-medium hover:bg-red-700 transition-colors">
                        Về trang chủ
                    </a>
                </div>
            </div>
        );
    }
}
