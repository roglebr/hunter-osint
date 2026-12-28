'use client';

import { useEffect, useState } from 'react';

export function OnlineCounter() {
  const [online, setOnline] = useState<number | null>(null);

  useEffect(() => {
    let sid = '';
    try {
      sid = window.sessionStorage.getItem('hunter_online_sid') || '';
      if (!sid) {
        sid =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `s_${Math.random().toString(36).slice(2, 12)}`;
        window.sessionStorage.setItem('hunter_online_sid', sid);
      }
    } catch {
      sid = `s_${Math.random().toString(36).slice(2, 12)}`;
    }

    let cancelled = false;
    const ping = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/online', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sid }),
          cache: 'no-store',
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { online?: number };
          if (typeof data.online === 'number') setOnline(data.online);
        }
      } catch {
        // Non-fatal
      }
    };

    ping();
    const timer = setInterval(ping, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (online === null) return null;

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-mono text-emerald-300"
      title="Pessoas ativas no site nos últimos 90 segundos"
    >
      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
      {online} online
    </span>
  );
}
