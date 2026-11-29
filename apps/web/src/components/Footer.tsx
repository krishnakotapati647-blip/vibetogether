import React from 'react';
import Link from 'next/link';
import { Film, Heart, Shield, HelpCircle, Info, Github } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-black text-[#a0a0b8] pt-12 pb-8 mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
          {/* Brand Info */}
          <div className="space-y-4 md:col-span-1">
            <Link href="/" className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center shadow-lg shadow-amber-500/20">
                <Film className="w-5 h-5 text-black" />
              </div>
              <span className="text-lg font-bold text-white tracking-tight">
                VIBE<span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500">TOGETHER</span>
              </span>
            </Link>
            <p className="text-xs text-[#6b6b80] leading-relaxed">
              Real-time cinematic watch parties. Experience YouTube, local media files, and synced Party Clocks together with crystal-clear voice and video.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Watch & Discover</h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/discover" className="hover:text-white transition-colors">
                  Trending Movies
                </Link>
              </li>
              <li>
                <Link href="/tv" className="hover:text-white transition-colors">
                  TV Series
                </Link>
              </li>
              <li>
                <Link href="/anime" className="hover:text-white transition-colors">
                  Anime Hub
                </Link>
              </li>
              <li>
                <Link href="/watchlist" className="hover:text-white transition-colors">
                  My Watchlist
                </Link>
              </li>
            </ul>
          </div>

          {/* Watch Party */}
          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Party Features</h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/create" className="hover:text-white transition-colors">
                  Create Room
                </Link>
              </li>
              <li>
                <Link href="/join" className="hover:text-white transition-colors">
                  Join with Code
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-white transition-colors">
                  Party Dashboard
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-white transition-colors">
                  Audio & Network Modes
                </Link>
              </li>
            </ul>
          </div>

          {/* Attribution & Legal */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-white mb-3">Attribution & Legal</h4>
            <div className="text-xs text-[#6b6b80] space-y-2">
              <p>
                This product uses the TMDB API but is not endorsed or certified by TMDB.
              </p>
              <div className="flex items-center space-x-3 pt-2">
                <Link href="/about" className="hover:text-white text-xs flex items-center gap-1">
                  <Info className="w-3.5 h-3.5" />
                  About
                </Link>
                <span>•</span>
                <span className="text-xs">No DRM Bypass</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between text-xs text-[#6b6b80]">
          <p>© {new Date().getFullYear()} VibeTogether. Built for cinematic shared experiences.</p>
          <div className="flex items-center space-x-4 mt-3 sm:mt-0">
            <Link href="/about" className="hover:text-white transition-colors">Privacy & Terms</Link>
            <Link href="/settings" className="hover:text-white transition-colors">Settings</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
