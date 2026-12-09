// Session wiring for React (no JSX): bootstrap, login, logout and the useSession hook.
import { useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import authApi from '../services/authApi';
import userApi from '../services/userApi';
import { setAccessToken } from '../api/tokenStore';
import { getSession, resetClientAuth, setSession, subscribeSession } from './sessionStore';
import {
    authenticatedSession,
    hasSessionHint,
    initSession,
    markSessionHint,
    migrateLegacyStorage,
    performLogout,
    saveDisplayInfo,
} from './authLogic';

// Multi-tab: each tab keeps its own in-memory access token; a logout in one tab tells the others to drop theirs.
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('auth') : null;
if (channel) {
    channel.onmessage = (event) => {
        if (event.data === 'logout') resetClientAuth();
    };
}

const storage = () => (typeof window !== 'undefined' ? window.localStorage : null);

// Applies a server-confirmed profile (from GET /api/users/me) to the in-memory session
export function applyServerUser(user) {
    saveDisplayInfo(storage(), user);
    setSession(authenticatedSession(user));
}

// Called after a successful login: keep the token in memory, then take the role from /api/users/me (server)
export async function startSession(accessToken) {
    setAccessToken(accessToken);
    markSessionHint(storage());
    const me = await userApi.getMyProfile();
    applyServerUser(me.data);
    return me.data;
}

let bootstrapPromise = null;
// Page load: one refresh through the shared cross-tab lock (HttpOnly cookie), then GET /api/users/me.
// Skipped (anonymous, no request) when no session hint is stored: visitors who never logged in send no refresh.
export function bootstrapSession() {
    if (!bootstrapPromise) {
        migrateLegacyStorage(storage());
        bootstrapPromise = initSession({
            hasSession: hasSessionHint(storage()),
            refresh: async () => (await authApi.refresh()).accessToken,
            fetchMe: async () => (await userApi.getMyProfile()).data,
        }).then((next) => {
            // a login finished while bootstrapping wins over a failed bootstrap
            if (getSession().status === 'authenticated' && next.status !== 'authenticated') return;
            if (next.user) {
                markSessionHint(storage());
                applyServerUser(next.user);
            } else {
                resetClientAuth();
                // network/5xx: the cookie may still be valid, keep the hint so the next page load tries again
                if (next.transient) markSessionHint(storage());
            }
        });
    }
    return bootstrapPromise;
}

export function useSession() {
    return useSyncExternalStore(subscribeSession, getSession, getSession);
}

// OWASP A07-10: logout always clears the client state, even when the API call fails, then goes to /login
export function useLogout() {
    const navigate = useNavigate();
    return () =>
        performLogout({
            callLogoutApi: () => authApi.logout(),
            clearClientState: () => {
                resetClientAuth();
                channel?.postMessage('logout');
            },
            navigate: (path) => navigate(path, { replace: true }),
            onError: (error) => console.error('Logout error:', error),
        });
}
