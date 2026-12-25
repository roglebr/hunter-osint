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

## Hunter Premium
Básico grátis: consultas essenciais (até 15 itens, sem busca profunda/cruzamento). Premium (código individual do comprador do curso Completo, ativar em `/premium`): investigação profunda, Maigret/scans completos, relatório/exportação. Bloqueio no servidor.
Configurar na Vercel: `PREMIUM_SESSION_SECRET`, `PREMIUM_ADMIN_SECRET`, `PREMIUM_CODE_HASHES` (hashes, nunca códigos). Gerar código: `node scripts/premium-code.mjs 365` ou POST `/api/premium/admin` com header `x-admin-secret`; adicionar entrada em `PREMIUM_CODE_HASHES` e redeploy. Revogar: remover hash e redeploy.
