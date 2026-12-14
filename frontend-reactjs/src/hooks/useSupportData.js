import { useEffect, useState } from 'react';

/**
 * Data of the customer care chat that the server recomputes (unread counters, conversation list): loaded now, then
 * again whenever the stream (re)connects or receives an event.
 * `fetcher` must be stable (module function or useCallback); null = nothing to load. `stream` null = load once.
 */
export default function useSupportData(fetcher, stream) {
    const [state, setState] = useState({ data: null, failed: false });

    useEffect(() => {
        if (!fetcher) return;
        let latest = 0; // answers may arrive out of order: only the newest request counts
        const refresh = () => {
            const request = ++latest;
            fetcher().then(
                (data) => request === latest && setState({ data, failed: false }),
                () => request === latest && setState((prev) => ({ ...prev, failed: true })),
            );
        };
        refresh();
        const unsubscribe = stream?.subscribe(refresh);
        return () => {
            latest = -1;
            unsubscribe?.();
        };
    }, [fetcher, stream]);

    return state;
}
