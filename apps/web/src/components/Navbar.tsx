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
          ? 'bg-[#07060d]/80 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/40 py-3'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="flex items-center space-x-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#7c5cff] to-[#3ea6ff] flex items-center justify-center shadow-lg shadow-[#7c5cff]/30 group-hover:scale-105 transition-transform">
            <Film className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white flex items-center gap-1.5">
              VIBE<span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7c5cff] to-[#3ea6ff]">TOGETHER</span>
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'text-white bg-white/10 shadow-sm'
                    : 'text-[#a0a0b8] hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Action Buttons */}
        <div className="hidden md:flex items-center space-x-3">
          <Link href="/join">
            <Button variant="ghost" size="sm">
              <Users className="w-4 h-4 mr-1.5" />
              Join Party
            </Button>
          </Link>
          <Link href="/create">
            <Button variant="primary" size="sm">
              <PlusCircle className="w-4 h-4 mr-1.5" />
              Start Party
            </Button>
          </Link>

          {user ? (
            <Link href="/profile">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#7c5cff] to-[#3ea6ff] p-[1.5px] cursor-pointer hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-full bg-[#0b0f24] flex items-center justify-center text-xs font-semibold text-white">
                  {user.name?.charAt(0).toUpperCase() || 'U'}
                </div>
              </div>
            </Link>
          ) : (
            <Link href="/login">
              <Button variant="glass" size="sm">
                <LogIn className="w-4 h-4 mr-1.5" />
                Sign In
              </Button>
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
        <div className="md:hidden glass-panel mx-4 mt-3 p-4 border border-white/10 bg-[#07060d]/95 backdrop-blur-2xl space-y-3">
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
                  <Icon className="w-4 h-4 text-[#7c5cff]" />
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
