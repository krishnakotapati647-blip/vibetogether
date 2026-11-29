'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Film, Users, Compass, Tv, Bookmark, PlusCircle, LogIn, User as UserIcon, Menu, X, Sparkles } from 'lucide-react';
import { Button } from './ui/Button';

export function Navbar() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<{ id: string; name: string; isGuest?: boolean } | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);

    // Check localStorage for logged-in user or guest
    const stored = localStorage.getItem('vt_user');
    if (stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        // ignore
      }
    }

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { href: '/discover', label: 'Movies', icon: Compass },
    { href: '/tv', label: 'TV Shows', icon: Tv },
    { href: '/anime', label: 'Anime', icon: Sparkles },
    { href: '/watchlist', label: 'Watchlist', icon: Bookmark },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        isScrolled
          ? 'bg-black/95 backdrop-blur-2xl border-b border-white/[0.08] shadow-2xl shadow-black py-3'
          : 'bg-transparent py-4'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="flex items-center space-x-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center shadow-lg shadow-amber-500/25 group-hover:scale-105 transition-transform">
            <Film className="w-5 h-5 text-black font-bold" />
          </div>
          <div>
            <span className="text-lg font-black tracking-tight text-white flex items-center gap-1">
              VIBE<span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500">TOGETHER</span>
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-1.5 bg-white/[0.03] border border-white/[0.06] rounded-full p-1 backdrop-blur-md">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  isActive
                    ? 'text-white bg-white/10 shadow-sm border border-white/10'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Action Buttons */}
        <div className="hidden md:flex items-center space-x-2.5">
          <Link href="/join">
            <button className="px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-amber-400 hover:bg-amber-500/10 border border-white/10 hover:border-amber-500/30 transition-all flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              <span>Join Party</span>
            </button>
          </Link>
          <Link href="/create">
            <button className="px-4 py-2 rounded-xl text-xs font-extrabold text-black bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600 hover:from-amber-400 hover:to-amber-500 shadow-md shadow-amber-500/25 border border-amber-300/40 transition-all flex items-center gap-1.5">
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Start Party</span>
            </button>
          </Link>

          {user ? (
            <Link href="/profile">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 p-[1.5px] cursor-pointer hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-xs font-bold text-amber-400">
                  {user.name?.charAt(0).toUpperCase() || 'U'}
                </div>
              </div>
            </Link>
          ) : (
            <Link href="/login">
              <button className="px-3.5 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 transition-all flex items-center gap-1.5">
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 rounded-xl text-[#a0a0b8] hover:text-white hover:bg-white/5 focus:outline-none"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile menu dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden glass-panel mx-4 mt-3 p-4 border border-white/10 bg-black/95 backdrop-blur-2xl space-y-3">
          <div className="flex flex-col space-y-1">
            {navLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center space-x-2 px-3 py-2.5 rounded-lg text-sm text-[#f0f0f5] hover:bg-white/10"
                >
                  <Icon className="w-4 h-4 text-amber-400" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-col space-y-2">
            <Link href="/create" onClick={() => setMobileMenuOpen(false)}>
              <Button variant="primary" className="w-full justify-center">
                <PlusCircle className="w-4 h-4 mr-1.5" />
                Start Party
              </Button>
            </Link>
            <Link href="/join" onClick={() => setMobileMenuOpen(false)}>
              <Button variant="glass" className="w-full justify-center">
                <Users className="w-4 h-4 mr-1.5" />
                Join with Code
              </Button>
            </Link>
            {user ? (
              <Link href="/profile" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="secondary" className="w-full justify-center">
                  <UserIcon className="w-4 h-4 mr-1.5" />
                  My Profile ({user.name})
                </Button>
              </Link>
            ) : (
              <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="secondary" className="w-full justify-center">
                  <LogIn className="w-4 h-4 mr-1.5" />
                  Sign In / Guest
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
