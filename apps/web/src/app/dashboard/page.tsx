'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Film,
  Users,
  PlusCircle,
  Play,
  Clock,
  Compass,
  Bookmark,
  Sparkles,
  TrendingUp,
  History,
  Activity,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { api } from '@/services/api';

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null);
  const [watchlist, setWatchlist] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [trending, setTrending] = useState<any[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem('vt_user');
    if (stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        // ignore
      }
    }

    // Load data
    api.getTrending('day').then((d) => setTrending(d.results?.slice(0, 4) || [])).catch(() => {});
    api.getWatchlist().then((d) => setWatchlist(d || [])).catch(() => {});
    api.getHistory().then((d) => setHistory(d || [])).catch(() => {});
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl glass-panel p-8 border-white/10 bg-gradient-to-r from-[#7c5cff]/20 via-[#0b0f24] to-[#3ea6ff]/10">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs font-medium text-white">
              <Sparkles className="w-3.5 h-3.5 text-[#7c5cff]" />
              Party Command Center
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Welcome back, {user?.name || 'Party Member'}!
            </h1>
            <p className="text-xs sm:text-sm text-[#a0a0b8]">
              Ready to host your next party or catch up on your personal watchlist?
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/create">
              <Button variant="primary">
                <PlusCircle className="w-4 h-4 mr-2" />
                Host New Party
              </Button>
            </Link>
            <Link href="/join">
              <Button variant="glass">
                <Users className="w-4 h-4 mr-2" />
                Join with Code
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#7c5cff]/10 border border-[#7c5cff]/20 flex items-center justify-center text-[#7c5cff]">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-white">{watchlist.length}</div>
            <div className="text-xs text-[#a0a0b8]">Saved to Watchlist</div>
          </div>
        </GlassCard>

        <GlassCard className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#3ea6ff]/10 border border-[#3ea6ff]/20 flex items-center justify-center text-[#3ea6ff]">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-white">{history.length}</div>
            <div className="text-xs text-[#a0a0b8]">Parties Attended</div>
          </div>
        </GlassCard>

        <GlassCard className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-white">100%</div>
            <div className="text-xs text-[#a0a0b8]">Sync Accuracy</div>
          </div>
        </GlassCard>

        <GlassCard className="p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-white">Balanced</div>
            <div className="text-xs text-[#a0a0b8]">Network Mode</div>
          </div>
        </GlassCard>
      </div>

      {/* 2-Column Section: Trending & Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recommended & Trending (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#7c5cff]" />
              Popular for Tonight&apos;s Party
            </h3>
            <Link href="/discover" className="text-xs text-[#7c5cff] hover:underline flex items-center gap-1">
              Browse More <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {trending.map((item) => (
              <Link key={item.id} href={`/movie/${item.id}`}>
                <div className="group rounded-xl overflow-hidden glass-panel border-white/10 hover:border-[#7c5cff]/50 transition-all cursor-pointer">
                  <div className="aspect-[2/3] bg-[#0b0f24] relative overflow-hidden">
                    {item.poster_path ? (
                      <img
                        src={`https://image.tmdb.org/t/p/w500${item.poster_path}`}
                        alt={item.title || item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#6b6b80]">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="p-2">
                    <p className="text-xs font-semibold text-white truncate group-hover:text-[#7c5cff]">
                      {item.title || item.name}
                    </p>
                    <p className="text-[10px] text-[#6b6b80]">★ {item.vote_average?.toFixed(1) || '8.0'}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Quick Watchlist (1 col) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Bookmark className="w-5 h-5 text-[#3ea6ff]" />
              My Watchlist
            </h3>
            <Link href="/watchlist" className="text-xs text-[#3ea6ff] hover:underline">
              View All
            </Link>
          </div>

          <GlassCard className="p-4 space-y-3">
            {watchlist.length > 0 ? (
              watchlist.slice(0, 4).map((w) => (
                <div key={w.id} className="flex items-center justify-between p-2 rounded-lg bg-white/5">
                  <div className="flex items-center gap-3 truncate">
                    <Film className="w-4 h-4 text-[#7c5cff] shrink-0" />
                    <span className="text-xs font-medium text-white truncate">{w.title}</span>
                  </div>
                  <Link href={`/movie/${w.tmdbId}`}>
                    <Button variant="ghost" size="sm" className="h-7 text-xs">
                      View
                    </Button>
                  </Link>
                </div>
              ))
            ) : (
              <div className="text-center py-8 space-y-3">
                <Bookmark className="w-8 h-8 text-[#6b6b80] mx-auto" />
                <p className="text-xs text-[#a0a0b8]">Your watchlist is empty.</p>
                <Link href="/discover">
                  <Button variant="secondary" size="sm">
                    Discover Movies
                  </Button>
                </Link>
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
