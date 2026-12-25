This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Google AdSense (opcional)

O suporte já está no código e fica **desligado** enquanto as variáveis de ambiente não forem definidas (nenhum espaço vazio é renderizado).

### Como ativar
1. Crie a conta em https://adsense.google.com e cadastre o site (hunter-osint.vercel.app ou domínio próprio).
2. No painel do AdSense, copie seu ID de editor (`ca-pub-XXXXXXXXXXXXXXXX`).
3. Na Vercel (Project → Settings → Environment Variables), defina:
   - `NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX`
   - (Opcional, após aprovação) crie blocos de anúncio responsivos e defina os IDs:
     - `NEXT_PUBLIC_ADSENSE_SLOT_HOME`
     - `NEXT_PUBLIC_ADSENSE_SLOT_DOCS`
     - `NEXT_PUBLIC_ADSENSE_SLOT_TOOLS`
4. Faça um novo deploy. A meta `google-adsense-account` e o `/ads.txt` passam a ser servidos automaticamente para verificação.
5. Aguarde a aprovação do site pelo Google. Sem slot IDs, só o script carrega (dá para usar Auto Ads pelo painel); com slot IDs, aparece 1 bloco rotulado "Publicidade" na home, em /docs e em /tools.
6. Nunca clique nos próprios anúncios nem peça cliques — viola a política do AdSense. Anúncios não aparecem em /login, no quadro investigativo nem em /configuracoes.

## Chaves de API do administrador
`/configuracoes` e `/api/user/keys` são exclusivos do administrador (`ADMIN_EMAIL`, padrão `faleconoscorbs@gmail.com`); outros usuários recebem redirect/403 sem campos nem valores. O admin vê só status mascarado. As chaves salvas são resolvidas no servidor e usadas nas investigações de todos os usuários — nunca retornam ao navegador de não-admin nem são aceitas do cliente. Para disponibilidade global é necessário Upstash/KV (`UPSTASH_REDIS_REST_URL/TOKEN` ou `KV_REST_API_URL/TOKEN`): sem ele, o cookie criptografado só existe no navegador do admin. Alternativa global: envs de provedor no servidor (ex.: `SERPAPI_API_KEY`, `VIRUSTOTAL_API_KEY`, `SHODAN_API_KEY`, `ABUSECH_AUTH_KEY`). Atenção a custo/rate limit: o consumo de todos os usuários cai na cota do administrador.

## Hunter Premium
Básico grátis: consultas essenciais (até 15 itens, sem busca profunda/cruzamento). Premium (código individual do comprador do curso Completo, ativar em `/premium`): investigação profunda, Maigret/scans completos, relatório/exportação. Bloqueio no servidor.
Configurar na Vercel: `PREMIUM_SESSION_SECRET`, `PREMIUM_ADMIN_SECRET`, `PREMIUM_CODE_HASHES` (códigos manuais antigos, hashes, nunca códigos).
### Automação Cakto → código automático (sem redeploy por venda)
Webhook: `POST https://hunter-osint.vercel.app/api/cakto/webhook`, eventos `purchase_approved`, `refund`, `chargeback` (V1 ou V2). Valida `X-Cakto-Signature` (`v1=HMAC-SHA256(timestamp.corpo)`, janela 5min) + `secret` do corpo. Compra aprovada do produto permitido gera código assinado determinístico (pedido+e-mail+produto) e envia ao aluno; retry gera o mesmo código e não reenvia e-mail se KV estiver ativo. Reembolso/chargeback revoga pelo hash do pedido.
Envs: `CAKTO_WEBHOOK_SECRET` (secret gerado ao criar webhook), `CAKTO_PREMIUM_PRODUCT_IDS` (IDs/short_ids do Completo, vírgula; vazio = fail-closed, salvo `CAKTO_WEBHOOK_ALLOW_ANY_PRODUCT=1` só teste), `RESEND_API_KEY` + `PREMIUM_EMAIL_FROM` (remetente verificado Resend; sem eles o código é gerado e o envio fica pendente mascarado no log, reenvie o evento após configurar), opcionais `PREMIUM_CODE_DAYS` (365), `NEXT_PUBLIC_SITE_URL`.
Revogação: com Upstash/KV (`UPSTASH_REDIS_REST_URL/TOKEN` ou `KV_REST_API_URL/TOKEN`) é automática no refund/chargeback e sessões param de validar em até 60s; sem KV, adicione o hash do pedido em `PREMIUM_REVOKED_ORDER_HASHES` e redeploy (limite documentado). Código manual antigo: `node scripts/premium-code.mjs 365`, entrada em `PREMIUM_CODE_HASHES`, redeploy; revogar removendo hash.
Testes: `node scripts/test-cakto-premium.mjs` (unitário) e integração com `BASE_URL`+secrets de teste contra servidor local (nunca e-mail real).

## Lote devedor/golpe (fontes gratuitas, sem chave)
Implementado em `src/lib/osint/debtorScam.ts`, integrado a CNPJ/CPF/nome/empresa/domínio/IP/e-mail (básico essencial; cruzamento profundo segue Premium): MTE Cadastro de Empregadores (TXT oficial, cache 12h, versão exibida), CVM companhias abertas (CSV diário, cache 24h), OpenPhish feed (cache 1h), OpenPGP keys.openpgp.org, Câmara/Senado Dados Abertos por nome (homônimo = hipótese), Team Cymru ASN via DoH, URLhaus também para domínio (abuse.ch hoje exige `ABUSECH_AUTH_KEY` gratuita opcional; sem ela, inconclusivo silencioso).
Já existiam e não foram duplicados: Wayback CDX, Gravatar, RIPEstat, URLhaus em IP, BrasilAPI FIPE/bancos (ferramentas), IBGE Nomes.
Descartadas como consulta automática (viram pivô oficial guiado e honesto, sem afirmar ausência): PGFN dívida ativa (API Serpro paga/captcha, base trimestral gigante), INPI marcas (API pública de busca ainda não liberada, base GB), BNDES operações (CSV desde 2002 sem consulta por CNPJ), ANP postos (CSV/Consulta Posto sem API), ThreatFox (401 sem Auth-Key). Nome igual nunca prova identidade; fonte bloqueada = inconclusivo.

## Pack Premium
Ferramentas do bônus do curso Completo ficam atrás do gate Premium no servidor (`/premium/tools` e pivôs da investigação profunda); nomes/links não são listados aqui nem nas páginas públicas.
