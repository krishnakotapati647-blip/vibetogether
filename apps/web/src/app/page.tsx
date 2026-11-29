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
  Lock,
  MessageSquare,
  Mic,
  Video,
  Volume2,
  Radio,
  Eye,
  Heart,
  Flame,
  Laugh,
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
  const [activeTab, setActiveTab] = useState<'youtube' | 'local' | 'partyclock' | 'screen'>('youtube');

  useEffect(() => {
    // Fetch initial trending preview
    api.getTrending('day')
      .then((data) => {
        if (data?.results) setTrendingMovies(data.results.slice(0, 6));
      })
      .catch(() => {
        // fallback
      });
  }, []);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      let token = localStorage.getItem('vt_token');
      if (!token) {
        const guest = await api.guestLogin('Party Host');
        localStorage.setItem('vt_token', guest.token);
        localStorage.setItem('vt_user', JSON.stringify(guest.user));
      }

      const room = await api.createRoom({
        name: quickPartyName.trim() || 'Epic Movie Night',
        visibility: 'PRIVATE',
        mediaType: activeTab,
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
    <div className="space-y-28 pb-24 overflow-hidden">
      {/* ─── Hero Section ───────────────────────────────────── */}
      <section className="relative pt-10 md:pt-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {/* Ambient Cosmic Radial Glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -z-10 pointer-events-none w-full max-w-7xl h-[650px] overflow-hidden">
          <div className="absolute top-[-80px] left-1/2 -translate-x-1/2 w-[700px] h-[450px] bg-gradient-to-tr from-violet-600/20 via-indigo-500/20 to-sky-400/10 rounded-full blur-[140px]" />
          <div className="absolute top-[180px] right-[-100px] w-[450px] h-[350px] bg-pink-500/10 rounded-full blur-[130px]" />
          <div className="absolute top-[150px] left-[-100px] w-[450px] h-[350px] bg-sky-500/10 rounded-full blur-[130px]" />
        </div>

        <div className="text-center space-y-6 max-w-4xl mx-auto">
          {/* Eyebrow Pill */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs font-semibold text-zinc-300 backdrop-blur-xl shadow-inner hover:border-violet-500/40 transition-colors">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
            <span className="tracking-wide">REELIPSE-INSPIRED SYNC ENGINE</span>
            <span className="text-zinc-600">•</span>
            <span className="text-violet-400 font-bold">100% FREE & ZERO EXTENSION</span>
          </div>

          {/* Main Cinematic Title */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white leading-[1.08]">
            Movie night, <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-zinc-200 to-violet-400">
              minus the distance.
            </span>
          </h1>

          {/* Subheadline */}
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Stream YouTube, local video files with <span className="text-white font-medium">zero server uploads</span>, or sync OTT streams with friends.
            Ultra-low latency playback, integrated voice/video calls, and live reactions.
          </p>

          {/* Call-to-Action Group */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
            <Link href="/create" className="w-full sm:w-auto">
              <button className="w-full sm:w-auto px-8 py-4 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-sky-500 hover:from-violet-500 hover:to-sky-400 text-white font-bold text-sm shadow-xl shadow-violet-500/30 hover:shadow-violet-500/50 transition-all flex items-center justify-center gap-2 group">
                <Play className="w-4 h-4 fill-white" />
                <span>Start a Watch Party — It&apos;s Free</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </Link>

            <Link href="/join" className="w-full sm:w-auto">
              <button className="w-full sm:w-auto px-7 py-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/20 text-white font-semibold text-sm backdrop-blur-xl transition-all flex items-center justify-center gap-2">
                <Users className="w-4 h-4 text-sky-400" />
                <span>Join with Code</span>
              </button>
            </Link>
          </div>

          {/* Feature Highlights Pills */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4 text-[12px] text-zinc-400 font-medium">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Sub-15ms Clock Sync</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Zero MB Server Upload</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>HD Video & Audio Calls</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Mobile & Desktop</span>
            </div>
          </div>
        </div>

        {/* ─── Interactive Theater Mockup ───────────────────── */}
        <div className="relative mt-16 max-w-5xl mx-auto">
          {/* Glowing Backlight */}
          <div className="absolute inset-0 bg-gradient-to-r from-violet-600/30 to-sky-500/20 blur-3xl rounded-3xl -z-10 transform scale-95" />

          {/* Mockup Frame */}
          <div className="rounded-2xl border border-white/[0.12] bg-[#090b14]/90 backdrop-blur-2xl shadow-2xl overflow-hidden">
            {/* Window Topbar */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-500/80" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                <div className="w-3 h-3 rounded-full bg-green-500/80" />
                <span className="ml-3 text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-emerald-400" />
                  https://vibetogether-alpha.vercel.app/room/movie-night
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-mono font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  IN SYNC (±8ms)
                </span>
              </div>
            </div>

            {/* Video Player Showcase Area */}
            <div className="relative aspect-video sm:aspect-[21/9] bg-gradient-to-b from-[#0b0f20] to-[#05060b] flex items-center justify-center overflow-hidden">
              {/* Cinematic Backdrop Pattern */}
              <div className="absolute inset-0 opacity-40 bg-[radial-gradient(#8b5cf6_1px,transparent_1px)] [background-size:24px_24px]" />

              {/* Simulated Movie Visual Content */}
              <div className="text-center space-y-3 z-10 p-6">
                <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-violet-600 to-sky-500 flex items-center justify-center text-white mx-auto shadow-2xl shadow-violet-500/50 animate-pulse-slow">
                  <Play className="w-7 h-7 fill-white ml-1" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-bold text-white tracking-tight">Interstellar (4K Ultra-HD)</h3>
                  <p className="text-xs text-zinc-400 font-mono">01:42:18 / 02:49:00 • 24.000 fps</p>
                </div>
              </div>

              {/* Floating Participant Bubbles (LiveKit Call Simulation) */}
              <div className="absolute top-4 left-4 z-20 flex flex-col gap-2">
                <div className="flex items-center gap-2 p-1.5 pr-3 rounded-full bg-black/60 border border-white/10 backdrop-blur-md">
                  <div className="w-7 h-7 rounded-full bg-violet-600 flex items-center justify-center text-white text-xs font-bold ring-2 ring-emerald-400">
                    A
                  </div>
                  <span className="text-[11px] text-white font-medium">Alex (Host)</span>
                  <Mic className="w-3 h-3 text-emerald-400 ml-1" />
                </div>
                <div className="flex items-center gap-2 p-1.5 pr-3 rounded-full bg-black/60 border border-white/10 backdrop-blur-md">
                  <div className="w-7 h-7 rounded-full bg-sky-600 flex items-center justify-center text-white text-xs font-bold">
                    S
                  </div>
                  <span className="text-[11px] text-zinc-300 font-medium">Sarah</span>
                </div>
              </div>

              {/* Floating Reaction Emojis */}
              <div className="absolute bottom-6 right-8 z-20 flex gap-2">
                <span className="text-2xl animate-bounce">🍿</span>
                <span className="text-2xl animate-bounce [animation-delay:200ms]">🔥</span>
                <span className="text-2xl animate-bounce [animation-delay:400ms]">❤️</span>
              </div>

              {/* Chat Bubble Simulation */}
              <div className="absolute bottom-4 left-4 z-20 max-w-xs p-3 rounded-xl bg-black/75 border border-white/10 backdrop-blur-md text-xs text-white space-y-1 shadow-lg">
                <div className="flex items-center gap-1.5 text-zinc-400 text-[10px]">
                  <MessageSquare className="w-3 h-3 text-violet-400" />
                  <span className="font-semibold text-violet-300">Sarah:</span>
                  <span>just now</span>
                </div>
                <p className="text-[11px] text-zinc-200">
                  This scene still gives me chills every time! 🤯
                </p>
              </div>

              {/* Scrubber Timeline Bar */}
              <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/10">
                <div className="h-full w-[60%] bg-gradient-to-r from-violet-600 to-sky-400 relative">
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md shadow-violet-500" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ─── Quick Inline Launch Section ──────────────────── */}
        <div className="mt-12 max-w-2xl mx-auto">
          <GlassCard glow="purple" className="border-white/10 bg-white/[0.02]">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-violet-400 fill-violet-400" />
                  Instant Watch Party Room
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">Start watching with friends in one click.</p>
              </div>
              <div className="flex gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
                {(['youtube', 'local', 'partyclock'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                      activeTab === t
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {t === 'youtube' ? 'YouTube' : t === 'local' ? 'Local File' : 'Party Clock'}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleQuickCreate} className="flex flex-col sm:flex-row gap-2.5">
              <Input
                placeholder="Give your party a name (e.g. Inception Movie Night)"
                value={quickPartyName}
                onChange={(e) => setQuickPartyName(e.target.value)}
                className="flex-1"
              />
              <Button
                variant="primary"
                type="submit"
                isLoading={loading}
                className="whitespace-nowrap px-6 py-2.5 bg-gradient-to-r from-violet-600 to-sky-500 font-bold text-xs"
              >
                Launch Room <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          </GlassCard>
        </div>
      </section>

      {/* ─── 4 Viewing Modes ─────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-3 mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-sky-400">
            <Radio className="w-3.5 h-3.5" />
            <span>UNIVERSAL COMPATIBILITY</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Four Ways to Watch with Anyone
          </h2>
          <p className="text-sm text-zinc-400 max-w-xl mx-auto">
            Choose the media mode that fits your hangout without privacy compromises or messy browser extensions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: YouTube */}
          <GlassCard hoverEffect glow="none" className="space-y-3.5 border-white/10 bg-white/[0.02]">
            <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
              <Tv className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">YouTube Sync</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Paste any public YouTube URL. Play, pause, seek, and drift corrections happen automatically across all screens.
            </p>
            <div className="pt-2 text-[11px] font-mono text-red-400/90">
              ✓ Free • Trailers • Documentaries
            </div>
          </GlassCard>

          {/* Card 2: Local Video */}
          <GlassCard hoverEffect glow="purple" className="space-y-3.5 border-violet-500/20 bg-violet-500/[0.02]">
            <div className="w-12 h-12 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400">
              <FileVideo className="w-6 h-6" />
            </div>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Local Video</h3>
              <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 font-mono">Zero Upload</span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Select your own local video file. File hashes verify matching content. Not a single byte is uploaded to any server.
            </p>
            <div className="pt-2 text-[11px] font-mono text-violet-400/90">
              ✓ 4K Support • MP4, MKV, WebM
            </div>
          </GlassCard>

          {/* Card 3: Party Clock */}
          <GlassCard hoverEffect glow="none" className="space-y-3.5 border-white/10 bg-white/[0.02]">
            <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Party Clock (OTT)</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Watch on Netflix, Prime Video, or Disney+. A synchronized shared party clock with a 3-2-1 countdown keeps everyone aligned.
            </p>
            <div className="pt-2 text-[11px] font-mono text-sky-400/90">
              ✓ Universal • Netflix • Prime • Hotstar
            </div>
          </GlassCard>

          {/* Card 4: Screen Share */}
          <GlassCard hoverEffect glow="none" className="space-y-3.5 border-white/10 bg-white/[0.02]">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Monitor className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">WebRTC Screen Share</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Stream a window or tab directly over LiveKit WebRTC with ultra-low latency and shared tab audio support.
            </p>
            <div className="pt-2 text-[11px] font-mono text-emerald-400/90">
              ✓ High Frame Rate • Audio Sharing
            </div>
          </GlassCard>
        </div>
      </section>

      {/* ─── Trending Movies Preview ─────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-violet-400" />
              <h2 className="text-2xl font-bold text-white tracking-tight">Trending Movies & Shows</h2>
            </div>
            <p className="text-xs text-zinc-400 mt-1">Discover popular titles and launch watch parties directly.</p>
          </div>
          <Link href="/discover" className="text-xs font-semibold text-violet-400 hover:text-white flex items-center gap-1 transition-colors">
            <span>Explore All</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {trendingMovies.length > 0
            ? trendingMovies.map((movie) => (
                <Link
                  key={movie.id}
                  href={`/movie/${movie.id}`}
                  className="group relative rounded-xl overflow-hidden border border-white/10 bg-white/[0.02] hover:border-violet-500/40 transition-all hover:scale-[1.02]"
                >
                  <div className="aspect-[2/3] w-full bg-zinc-900 relative">
                    {movie.poster_path ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
                        alt={movie.title || movie.name}
                        className="w-full h-full object-cover group-hover:opacity-90 transition-opacity"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <Film className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] font-bold text-amber-400 flex items-center gap-0.5">
                      <Star className="w-3 h-3 fill-amber-400" />
                      {movie.vote_average?.toFixed(1) || '7.5'}
                    </div>
                  </div>
                  <div className="p-2.5">
                    <h4 className="text-xs font-semibold text-white truncate group-hover:text-violet-400 transition-colors">
                      {movie.title || movie.name}
                    </h4>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {movie.release_date?.substring(0, 4) || 'Movie'}
                    </p>
                  </div>
                </Link>
              ))
            : [1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="aspect-[2/3] rounded-xl bg-white/[0.02] border border-white/10 animate-pulse" />
              ))}
        </div>
      </section>

      {/* ─── Why VibeTogether Comparison ────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <GlassCard className="p-8 sm:p-12 border-white/10 bg-white/[0.02]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold font-mono">
                ENGINEERED FOR REAL FRIENDS
              </span>
              <h2 className="text-3xl font-extrabold text-white tracking-tight">
                No Discord. No Extensions. <br />
                Just One Click to Watch.
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Traditional watch party extensions force every friend to install bloated browser extensions, create accounts, and run Discord on the side for audio. VibeTogether brings everything into a single, high-performance browser tab.
              </p>
              <div className="space-y-2.5 pt-2 text-xs text-zinc-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Works on mobile phones, tablets, Mac, Windows, and Linux</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>LiveKit-powered WebRTC video calls with movie-mode auto-ducking</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>End-to-end zero upload local video verification</span>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-black/60 border border-white/10 space-y-4">
              <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                VibeTogether vs Legacy Tools
              </div>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="text-zinc-300">Browser Extension Needed?</span>
                  <span className="text-emerald-400 font-bold">No (Pure Web)</span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="text-zinc-300">Local Video Files Support</span>
                  <span className="text-emerald-400 font-bold">Yes (Zero Upload)</span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="text-zinc-300">Integrated Voice & Webcams</span>
                  <span className="text-emerald-400 font-bold">Built-in (LiveKit)</span>
                </div>
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="text-zinc-300">Works on Smartphones</span>
                  <span className="text-emerald-400 font-bold">100% Mobile Ready</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">Cost</span>
                  <span className="text-emerald-400 font-bold">$0.00 Forever</span>
                </div>
              </div>
            </div>
          </div>
        </GlassCard>
      </section>
    </div>
  );
}
