'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  ChevronDown,
  Crown,
  KeyRound,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Network,
  Search,
  Layers,
  User,
  X,
} from 'lucide-react';
import { OnlineCounter } from '@/components/OnlineCounter';
import { useAuth } from '@/lib/useAuth';

interface NavbarProps {
  lang?: 'pt' | 'en';
  onToggleLang?: (lang: 'pt' | 'en') => void;
  showBoardLink?: boolean;
}

export function Navbar({ lang = 'pt', onToggleLang, showBoardLink = true }: NavbarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const isEn = lang === 'en';

  const navItems = [
    ...(showBoardLink
      ? [
          {
            href: user ? '/boards' : '/login',
            label: isEn ? 'Boards' : 'Quadros',
            icon: LayoutGrid,
            active: pathname?.startsWith('/boards'),
          },
        ]
      : []),
    {
      href: '/tools',
      label: isEn ? 'Tools' : 'Ferramentas',
      icon: Network,
      active: pathname?.startsWith('/tools'),
    },
    {
      href: '/plataformas',
      label: isEn ? 'Platforms' : 'Plataformas',
      icon: Layers,
      active: pathname?.startsWith('/plataformas'),
    },
    {
      href: '/dorks',
      label: 'Dorks',
      icon: Search,
      active: pathname?.startsWith('/dorks'),
    },
    {
      href: '/docs',
      label: isEn ? 'Guides' : 'Guias',
      icon: BookOpen,
      active: pathname?.startsWith('/docs'),
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Brand + Online */}
        <div className="flex items-center gap-3 shrink-0">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-400 group-hover:bg-blue-600/30 transition">
              <span className="font-display text-sm">H</span>
            </div>
            <span className="font-display text-xl tracking-wider text-white">HUNTER</span>
          </Link>
          <OnlineCounter />
        </div>

        {/* Center: Clean Desktop Links */}
        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                item.active
                  ? 'bg-zinc-800/90 text-white'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <item.icon className="h-3.5 w-3.5 text-zinc-400" />
              {item.label}
            </Link>
          ))}
          <Link
            href="/premium"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              pathname?.startsWith('/premium')
                ? 'bg-amber-500/20 text-amber-200'
                : 'text-amber-300/90 hover:bg-amber-500/10 hover:text-amber-200'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            Premium
          </Link>
        </nav>

        {/* Right: Lang + User Menu + Mobile Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {onToggleLang && (
            <div className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/80 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onToggleLang('pt')}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  lang === 'pt' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => onToggleLang('en')}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  lang === 'en' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>
          )}

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition"
              >
                <User className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline max-w-[120px] truncate">{user.name}</span>
                <ChevronDown className="h-3 w-3 text-zinc-400" />
              </button>

              {userMenuOpen && (
                <div
                  onMouseLeave={() => setUserMenuOpen(false)}
                  className="absolute right-0 mt-2 w-52 rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-2xl"
                >
                  <div className="px-3 py-2 border-b border-zinc-800 mb-1">
                    <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{user.email}</p>
                  </div>
                  <Link
                    href="/boards"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
                  >
                    <LayoutGrid className="h-3.5 w-3.5 text-blue-400" />
                    Meus Quadros
                  </Link>
                  {user.isAdmin && (
                    <Link
                      href="/configuracoes"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                      Configurações de API
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-red-300 hover:bg-red-500/10"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sair
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition shadow-lg shadow-blue-600/20"
            >
              <LogIn className="h-3.5 w-3.5" />
              {isEn ? 'Sign in' : 'Entrar'}
            </Link>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:text-white"
            aria-label="Abrir menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-zinc-800 bg-zinc-950 px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                item.active ? 'bg-zinc-800 text-white' : 'text-zinc-300 hover:bg-zinc-900'
              }`}
            >
              <item.icon className="h-4 w-4 text-zinc-400" />
              {item.label}
            </Link>
          ))}
          <Link
            href="/premium"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-amber-300 hover:bg-amber-500/10"
          >
            <Crown className="h-4 w-4" />
            Premium
          </Link>
        </div>
      )}
    </header>
  );
}
