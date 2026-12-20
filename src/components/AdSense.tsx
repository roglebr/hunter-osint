'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim();
const VALID_CLIENT = CLIENT && /^ca-pub-\d+$/.test(CLIENT) ? CLIENT : undefined;

// Páginas onde anúncio nunca deve aparecer (política do AdSense e UX):
// login, quadro investigativo e configurações.
const BLOCKED_PREFIXES = ['/login', '/boards', '/configuracoes'];

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

let scriptInjected = false;

function ensureScript() {
  if (!VALID_CLIENT || scriptInjected || typeof document === 'undefined') return;
  scriptInjected = true;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${VALID_CLIENT}`;
  document.head.appendChild(script);
}

/**
 * Bloco de anúncio discreto e rotulado. Sem NEXT_PUBLIC_ADSENSE_CLIENT
 * (ou sem slotId), renderiza nada — nenhum espaço vazio no layout.
 * Com client definido e slot vazio, apenas o script é carregado
 * (Auto Ads pode ser ativado no painel do AdSense).
 */
export function AdSlot({ slotId, className = '' }: { slotId?: string; className?: string }) {
  const pathname = usePathname();
  const pushed = useRef(false);
  const blocked = BLOCKED_PREFIXES.some((p) => pathname?.startsWith(p));
  const slot = slotId?.trim();

  useEffect(() => {
    if (!VALID_CLIENT || blocked) return;
    ensureScript();
    if (!slot || pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense ainda carregando ou bloqueado: falha silenciosa.
    }
  }, [blocked, slot]);

  if (!VALID_CLIENT || blocked || !slot) return null;

  return (
    <aside aria-label="Publicidade" className={`mx-auto w-full max-w-4xl px-4 py-6 ${className}`}>
      <p className="mb-2 text-center text-[10px] uppercase tracking-widest text-zinc-600">
        Publicidade
      </p>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={VALID_CLIENT}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
