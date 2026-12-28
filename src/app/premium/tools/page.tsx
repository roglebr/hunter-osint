import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { hasPremium } from '@/lib/premium';
import { PREMIUM_PACK } from '@/lib/premiumPack';

// Server Component: sem Premium, nomes/links do pack nem são renderizados.
export default function PremiumToolsPage() {
  return <Suspense fallback={<main style={{ padding: 24, fontFamily: 'system-ui' }}>Carregando…</main>}><PremiumTools /></Suspense>;
}

async function PremiumTools() {
  await connection();
  const premium = await hasPremium();
  if (!premium) {
    return (
      <main style={{ maxWidth: 640, margin: '48px auto', padding: 24, fontFamily: 'system-ui', color: '#e4e4e7' }}>
        <p style={{ marginBottom: 20 }}>
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 999,
              border: '1px solid #27272a',
              background: '#18181b',
              color: '#e4e4e7',
              fontSize: 13,
              textDecoration: 'none',
            }}
          >
            ← Voltar para a página inicial
          </Link>
        </p>
        <h1 style={{ color: '#fff' }}>Ferramentas Premium</h1>
        <p>Área exclusiva de quem ativou o Hunter Premium com o código do Completo do Investigador Digital Profissional — Pós-golpe: localizar pessoas, bens e registros públicos, preservar evidências e montar relatório.</p>
        <p><Link href="/premium">Ativar meu código Premium</Link></p>
      </main>
    );
  }
  return (
    <main style={{ maxWidth: 960, margin: '40px auto', padding: 24, fontFamily: 'system-ui', color: '#e4e4e7' }}>
      <p style={{ marginBottom: 20 }}>
        <Link
          href="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 999,
            border: '1px solid #27272a',
            background: '#18181b',
            color: '#e4e4e7',
            fontSize: 13,
            textDecoration: 'none',
          }}
        >
          ← Voltar para a página inicial
        </Link>
      </p>
      <h1 style={{ color: '#fff' }}>Pack Premium — 43 ferramentas do caso ocorrido</h1>
      <p>
        Para o caso que já ocorreu — recebedor e empresa, processos e bens,
        preservação e relatório de cobrança. São pivôs guiados: o Hunter não
        automatiza nem envia seus dados para estas ferramentas. Você abre,
        confere a finalidade e digita só no site oficial. Resultado é pista até
        confirmar em fonte primária, sem promessa de recuperar dinheiro ou
        localizar qualquer pessoa.
      </p>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', marginTop: 24 }}>
        {PREMIUM_PACK.map((t) => (
          <section key={t.id} style={{ border: `1px solid ${t.restricted ? '#7f1d1d' : '#27272a'}`, borderRadius: 16, padding: 18, background: '#09090b' }}>
            <p style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: t.restricted ? '#fca5a5' : '#fbbf24', margin: 0 }}>
              {t.category}{t.restricted ? ' — uso restrito' : ''}
            </p>
            <h2 style={{ color: '#fff', fontSize: 18, margin: '8px 0' }}>{t.name}</h2>
            <p style={{ fontSize: 14, lineHeight: 1.5 }}>{t.when}</p>
            <p style={{ fontSize: 13, color: '#a1a1aa' }}><strong>Entrada:</strong> {t.input}</p>
            <p style={{ fontSize: 13, color: '#a1a1aa' }}><strong>Custo:</strong>{' '}
              <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontWeight: 700, color: '#111827', background: t.cost.startsWith('GRATUIT') ? '#4ade80' : t.cost.startsWith('FREEMIUM') ? '#facc15' : '#fca5a5' }}>
                {t.cost.startsWith('GRATUIT') ? 'GRATUITA' : t.cost.startsWith('FREEMIUM') ? 'FREEMIUM' : 'PAGA / VARIA'}
              </span>{' '}{t.cost}</p>
            <p style={{ fontSize: 13, color: t.restricted ? '#fecaca' : '#a1a1aa' }}><strong>Limite:</strong> {t.limit}</p>
            <a href={t.url} target="_blank" rel="noreferrer"
               style={{ display: 'inline-block', marginTop: 8, padding: '10px 16px', borderRadius: 10, background: '#b45309', color: '#fff', fontWeight: 600, textDecoration: 'none' }}>
              Abrir ferramenta
            </a>
          </section>
        ))}
      </div>
      <p style={{ marginTop: 24, fontSize: 13, color: '#a1a1aa' }}>
        Checklist: acolhimento e original preservado, protocolo de MED/BO
        registrado quando couber, finalidade legítima em uma frase, dado obtido
        licitamente, mínimo necessário, confirmação em fonte primária e registro
        de data, entrada, saída e limite no relatório. Se um item falhar, pare.
      </p>
    </main>
  );
}
