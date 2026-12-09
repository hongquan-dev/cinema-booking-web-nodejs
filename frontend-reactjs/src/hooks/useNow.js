import { useEffect, useState } from 'react';

/** Current time (ms), refreshed every `intervalMs` (for countdowns). */
export default function useNow(intervalMs = 1000) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(timer);
    }, [intervalMs]);
    return now;
}
