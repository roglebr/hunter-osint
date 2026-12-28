'use client';

import Link from 'next/link';
import { BookOpen, KeyRound, LayoutGrid, LogIn, LogOut, Network, User } from 'lucide-react';
import { OnlineCounter } from '@/components/OnlineCounter';
import { useAuth } from '@/lib/useAuth';

interface NavbarProps {
  lang?: 'pt' | 'en';
  onToggleLang?: (lang: 'pt' | 'en') => void;
  showBoardLink?: boolean;
}

export function Navbar({ lang = 'pt', onToggleLang, showBoardLink = true }: NavbarProps) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-400 group-hover:bg-blue-600/30 transition">
              <span className="font-display text-sm">H</span>
            </div>
            <span className="font-display text-xl tracking-wider text-white">HUNTER</span>
          </Link>
          <OnlineCounter />
        </div>

        <nav className="flex items-center gap-2 sm:gap-3">
          {onToggleLang && (
            <div className="flex items-center rounded-full border border-zinc-800 bg-zinc-900/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onToggleLang('pt')}
                className={`rounded-full px-2.5 py-1 transition ${
                  lang === 'pt' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                🇧🇷 PT
              </button>
              <button
                type="button"
                onClick={() => onToggleLang('en')}
                className={`rounded-full px-2.5 py-1 transition ${
                  lang === 'en' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                🇺🇸 EN
              </button>
            </div>
          )}

          <Link
            href="/tools"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
          >
            <Network className="h-3.5 w-3.5 text-cyan-400" />
            {lang === 'en' ? 'Network Tools' : 'Ferramentas de Rede'}
          </Link>

          <Link
            href="/plataformas"
            className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
          >
            {lang === 'en' ? 'Platforms' : 'Plataformas'}
          </Link>

          <Link
            href="/dorks"
            className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
          >
            {lang === 'en' ? 'Google Dorks' : 'Dorks Google'}
          </Link>

          <Link href="/premium" className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3.5 py-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 transition">Premium</Link>
          <Link
            href="/docs"
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/60 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-400" />
            {lang === 'en' ? 'Guides' : 'Guias'}
          </Link>

          {showBoardLink && (
            <Link
              href={user ? '/boards' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-500 transition shadow-lg shadow-blue-600/20"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {lang === 'en' ? 'Workspace' : 'Meus Quadros'}
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              {user.isAdmin && (
              <Link
                href="/configuracoes"
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
                title="Configurações de API (administrador)"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              </Link>
              )}
              <span
                className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-300"
                title={user.email}
              >
                <User className="h-3.5 w-3.5 text-emerald-400" />
                {user.name}
              </span>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:border-red-500/40 hover:text-red-300 transition"
                title="Sair da conta"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white transition"
            >
              <LogIn className="h-3.5 w-3.5 text-blue-400" />
              Entrar
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
