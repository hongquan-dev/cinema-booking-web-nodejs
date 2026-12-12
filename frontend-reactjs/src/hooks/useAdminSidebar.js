import { useEffect, useState } from 'react';

const STORAGE_KEY = 'isSidebarOpen';

// < md (768px): sidebar is an overlay drawer
const isMobileViewport = () =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

/**
 * Open/closed state of the admin sidebar.
 * Desktop: remembered in localStorage across pages.
 * Phone: always starts closed (the drawer would otherwise cover every page opened from it)
 * and does not overwrite the desktop preference.
 */
export default function useAdminSidebar() {
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        if (isMobileViewport()) return false;
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved !== null ? JSON.parse(saved) === true : false;
        } catch {
            return false;
        }
    });

    useEffect(() => {
        if (!isMobileViewport()) localStorage.setItem(STORAGE_KEY, JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    return [isSidebarOpen, setIsSidebarOpen];
}
