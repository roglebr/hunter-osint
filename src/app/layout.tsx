import type { Metadata } from 'next';
import { Days_One, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

const daysOne = Days_One({
  weight: '400',
  variable: '--font-days-one',
  subsets: ['latin'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
});

const adsenseClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim();

export const metadata: Metadata = {
  title: 'HUNTER — Inteligência OSINT & Quadro Investigativo',
  description:
    'Conecte os pontos e resolva casos em segundos com o mapa interativo de investigação OSINT.',
  ...(adsenseClient && /^ca-pub-\d+$/.test(adsenseClient)
    ? { other: { 'google-adsense-account': adsenseClient } }
    : {}),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${daysOne.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-950 text-zinc-100 font-sans overflow-x-hidden selection:bg-blue-600/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
