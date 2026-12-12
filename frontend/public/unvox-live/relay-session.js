
/* UNVOX_LOCAL_SESSION_V1 */
(() => {
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) return;
    const key = "unvox_relay_requester";
    try {
        const previous = localStorage.getItem(key);
        if (previous && !sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, previous);
        }
        setInterval(() => {
            try {
                const current = sessionStorage.getItem(key);
                if (current) localStorage.setItem(key, current);
            } catch (_) {}
        }, 500);
    } catch (_) {}
})();

(()=>{const m=location.hash.match(/^#relay:([A-Za-z0-9_-]+)$/);if(m){sessionStorage.setItem('unvox_relay_requester',m[1]);history.replaceState(null,'','#relay');}})();