'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Film,
  Users,
  Play,
  Tv,
  FileVideo,
  Monitor,
  Clock,
  Sparkles,
  ShieldCheck,
  Zap,
  ArrowRight,
  TrendingUp,
  Star,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';

export default function LandingPage() {
  const router = useRouter();
  const [partyCode, setPartyCode] = useState('');
  const [quickPartyName, setQuickPartyName] = useState('');
  const [trendingMovies, setTrendingMovies] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Fetch initial trending preview
    api.getTrending('day')
      .then((data) => {
        if (data?.results) setTrendingMovies(data.results.slice(0, 6));
      })
      .catch(() => {
        // fallback sample
      });
  }, []);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Ensure user is signed in as guest if no token
      let token = localStorage.getItem('vt_token');
      if (!token) {
        const guest = await api.guestLogin('Party Host');
        localStorage.setItem('vt_token', guest.token);
        localStorage.setItem('vt_user', JSON.stringify(guest.user));
      }

      const room = await api.createRoom({
        name: quickPartyName.trim() || 'Epic Movie Night',
        visibility: 'PRIVATE',
      });
      router.push(`/room/${room.publicId}`);
    } catch (err: any) {
      alert(err.message || 'Failed to create party');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyCode.trim()) return;
    router.push(`/room/${partyCode.trim()}`);
  };

  return (
    <div className="space-y-24 pb-16">
      {/* ─── Hero Section ───────────────────────────────────── */}
      <section className="relative pt-12 md:pt-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="absolute inset-0 -z-10 flex items-center justify-center">
          <div className="w-[500px] h-[500px] bg-[#7c5cff]/15 rounded-full blur-[140px]" />
          <div className="w-[400px] h-[400px] bg-[#3ea6ff]/10 rounded-full blur-[120px] ml-40" />
        </div>

        <div className="text-center space-y-6 max-w-3xl mx-auto">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-[#7c5cff] backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Next-Generation Real-Time Watch Parties</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Watch Movies Together, <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7c5cff] via-[#3ea6ff] to-[#a855f7]">
              Even When Miles Apart.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#a0a0b8] max-w-2xl mx-auto">
            Synchronized YouTube, local video files, and synced Party Clocks for any OTT.
            Crystal clear video calls, real-time reactions, hype polls, and smart drift correction.
          </p>

          {/* Quick Action Panels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto pt-6 text-left">
            {/* Create Party Card */}
            <GlassCard glow="purple" className="border-[#7c5cff]/30">
              <h3 className="text-base font-semibold text-white flex items-center gap-2 mb-2">
                <Play className="w-4 h-4 text-[#7c5cff] fill-[#7c5cff]" />
                Host a Party Instantly
              </h3>
              <p className="text-xs text-[#a0a0b8] mb-4">No sign-up required. Start a private room in seconds.</p>
              <form onSubmit={handleQuickCreate} className="space-y-3">
                <Input
                  placeholder="Party Name (e.g., Dune Marathon)"
                  value={quickPartyName}
                  onChange={(e) => setQuickPartyName(e.target.value)}
                />
                <Button variant="primary" type="submit" isLoading={loading} className="w-full">
                  Create Watch Party
                </Button>
              </form>
            </GlassCard>

            {/* Join Party Card */}
            <GlassCard glow="blue" className="border-[#3ea6ff]/30">
              <h3 className="text-base font-semibold text-white flex items-center gap-2 mb-2">
                <Users className="w-4 h-4 text-[#3ea6ff]" />
                Join with Room Code
              </h3>
              <p className="text-xs text-[#a0a0b8] mb-4">Enter a 10-character code or invite token.</p>
              <form onSubmit={handleQuickJoin} className="space-y-3">
                <Input
                  placeholder="Enter Party Code (e.g. abc123defg)"
                  value={partyCode}
                  onChange={(e) => setPartyCode(e.target.value)}
                />
                <Button variant="secondary" type="submit" className="w-full">
                  Join Room <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </form>
            </GlassCard>
          </div>
        </div>
      </section>

      {/* ─── 4 Viewing Modes ─────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-3 mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Four Powerful Ways to Watch Together
          </h2>
          <p className="text-sm text-[#a0a0b8] max-w-xl mx-auto">
            Choose the media mode that fits your hangout without privacy compromises or DRM violations.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <GlassCard hoverEffect glow="none" className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
              <Tv className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">YouTube Sync</h3>
            <p className="text-xs text-[#a0a0b8] leading-relaxed">
              Paste any public YouTube URL. Play, pause, seek, and drift corrections happen automatically across all screens.
            </p>
          </GlassCard>

          <GlassCard hoverEffect glow="none" className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#7c5cff]/10 border border-[#7c5cff]/20 flex items-center justify-center text-[#7c5cff]">
              <FileVideo className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">Local Video Mode</h3>
            <p className="text-xs text-[#a0a0b8] leading-relaxed">
              Each user selects their own local video file. File hashes are verified locally—no media is ever uploaded to any server.
            </p>
          </GlassCard>

          <GlassCard hoverEffect glow="none" className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#3ea6ff]/10 border border-[#3ea6ff]/20 flex items-center justify-center text-[#3ea6ff]">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">Party Clock (Any OTT)</h3>
            <p className="text-xs text-[#a0a0b8] leading-relaxed">
              Watch on Netflix, Prime Video, or Disney+. A synchronized shared party clock with a 3-2-1 countdown keeps everyone aligned.
            </p>
          </GlassCard>

          <GlassCard hoverEffect glow="none" className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Monitor className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-white">WebRTC Screen Share</h3>
            <p className="text-xs text-[#a0a0b8] leading-relaxed">
              Stream a window or tab directly over LiveKit WebRTC with ultra-low latency and shared tab audio support.
            </p>
          </GlassCard>
        </div>
      </section>

      {/* ─── Trending Movies Preview ─────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-[#7c5cff]" />
              Trending Titles To Watch
            </h2>
            <p className="text-xs text-[#a0a0b8]">Updated live from TMDB. Click any title to start a party.</p>
          </div>
          <Link href="/discover">
            <Button variant="ghost" size="sm">
              Explore All <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {trendingMovies.length > 0
            ? trendingMovies.map((movie) => (
                <Link key={movie.id} href={`/movie/${movie.id}`}>
                  <div className="group relative rounded-xl overflow-hidden glass-panel border-white/10 hover:border-[#7c5cff]/50 transition-all cursor-pointer">
                    <div className="aspect-[2/3] bg-[#0b0f24] relative overflow-hidden">
                      {movie.poster_path ? (
                        <img
                          src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
                          alt={movie.title || movie.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#6b6b80]">
                          No Poster
                        </div>
                      )}
                      <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] font-semibold text-amber-400 flex items-center gap-0.5">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {movie.vote_average?.toFixed(1) || 'N/A'}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <h4 className="text-xs font-semibold text-white truncate group-hover:text-[#7c5cff] transition-colors">
                        {movie.title || movie.name}
                      </h4>
                      <p className="text-[10px] text-[#6b6b80] mt-0.5">
                        {movie.release_date?.slice(0, 4) || movie.first_air_date?.slice(0, 4) || 'Movie'}
                      </p>
                    </div>
                  </div>
                </Link>
              ))
            : [1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse border border-white/5" />
              ))}
        </div>
      </section>

      {/* ─── Social & Interactive Features ───────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <GlassCard className="border-white/10 bg-gradient-to-br from-white/[0.03] to-[#0b0f24]/80 p-8 sm:p-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-[#3ea6ff]/10 text-xs font-medium text-[#3ea6ff]">
                <Zap className="w-3.5 h-3.5" />
                <span>Live Interactive Experience</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                More Than Just Video. Real Party Energy.
              </h2>
              <p className="text-sm text-[#a0a0b8] leading-relaxed">
                Enjoy snack breaks with synchronized countdowns, live hype emoji bursts, interactive polls, spoiler-masked chat messages, and smart movie-mode mic controls that prevent echo during intense scenes.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-[#f0f0f5]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7c5cff]" />
                  <span>Push-to-Talk (Space bar)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7c5cff]" />
                  <span>Snack & Bathroom Timers</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7c5cff]" />
                  <span>Interactive Live Polls</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7c5cff]" />
                  <span>Smart Network Mode</span>
                </div>
              </div>
            </div>

            <div className="flex justify-center">
              <div className="w-full max-w-sm glass-panel p-6 border-white/15 bg-black/40 space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs font-semibold text-white">Party Live Chat</span>
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> 4 In Sync
                  </span>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="bg-white/5 p-2 rounded-lg">
                    <span className="font-semibold text-[#7c5cff]">Aria:</span> Wait for me, grabbed popcorn! 🍿
                  </div>
                  <div className="bg-white/5 p-2 rounded-lg">
                    <span className="font-semibold text-[#3ea6ff]">David:</span> That plot twist was insane!! 🤯
                  </div>
                  <div className="bg-white/5 p-2 rounded-lg">
                    <span className="font-semibold text-amber-400">System:</span> Host initiated 3-min Snack Break
                  </div>
                </div>
                <Link href="/create">
                  <Button variant="primary" size="sm" className="w-full">
                    Experience it Now
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </GlassCard>
      </section>
    </div>
  );
}
