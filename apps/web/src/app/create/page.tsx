'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Film,
  Lock,
  Users,
  Shield,
  Tv,
  FileVideo,
  Clock,
  Monitor,
  Sparkles,
  ArrowRight,
  UploadCloud,
  CheckCircle2,
  X,
  Play,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';
import { setPendingLocalFile, formatFileSize, parseYouTubeVideoId } from '@/lib/utils';
import { saveLocalFileToStorage } from '@/lib/localFileStorage';

export default function CreatePartyPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [mediaType, setMediaType] = useState<'youtube' | 'local' | 'partyclock' | 'screen'>('youtube');
  const [mediaTitle, setMediaTitle] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [controlMode, setControlMode] = useState<'HOST_ONLY' | 'EVERYONE' | 'REQUEST'>('EVERYONE');
  const [chatEnabled, setChatEnabled] = useState(true);
  const [maxParticipants, setMaxParticipants] = useState(12);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Handle local file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLocalFile(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      if (!name.trim()) setName(cleanName);
      if (!mediaTitle.trim()) setMediaTitle(cleanName);
    }
  };

  const removeLocalFile = () => {
    setLocalFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const applyPreset = (preset: 'movie' | 'chill' | 'private') => {
    if (preset === 'movie') {
      setName('Epic Movie Night');
      setControlMode('HOST_ONLY');
      setMaxParticipants(12);
    } else if (preset === 'chill') {
      setName('Friends Hangout');
      setControlMode('EVERYONE');
      setMaxParticipants(8);
    } else if (preset === 'private') {
      setName('VIP Watch Lounge');
      setControlMode('HOST_ONLY');
      setPassword('1234');
      setMaxParticipants(4);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide a name for the watch party');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // Ensure user is signed in or guest
      let token = localStorage.getItem('vt_token');
      if (!token) {
        const guest = await api.guestLogin('Party Host');
        localStorage.setItem('vt_token', guest.token);
        localStorage.setItem('vt_user', JSON.stringify(guest.user));
      }

      const room = await api.createRoom({
        name: name.trim(),
        visibility: password ? 'PRIVATE' : 'PUBLIC',
        password: password.trim() || undefined,
        maxParticipants,
        controlMode,
        mediaType,
        mediaTitle: mediaTitle.trim() || undefined,
      });

      // If YouTube URL provided, save it to session
      if (mediaType === 'youtube' && youtubeUrl.trim()) {
        const vid = parseYouTubeVideoId(youtubeUrl.trim()) || youtubeUrl.trim();
        sessionStorage.setItem(`room_${room.publicId}_yt`, vid);
      }

      // If Local Video File provided, register it in memory and IndexedDB for instant room load & refresh persistence
      if (mediaType === 'local' && localFile) {
        setPendingLocalFile(localFile, room.publicId);
        await saveLocalFileToStorage(room.publicId, localFile, 0);
      }

      router.push(`/room/${room.publicId}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create room. Please verify your connection.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 space-y-8">
      {/* ─── Header ────────────────────────────────────────── */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-400 backdrop-blur-md">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          <span>Cinematic Real-Time Room Setup</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          Create a Watch Party
        </h1>
        <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
          Stream YouTube, your own local files without server uploads, or sync OTT streams with friends.
        </p>

        {/* Quick Presets */}
        <div className="flex items-center justify-center gap-2 pt-2">
          <span className="text-[11px] text-zinc-500 uppercase font-medium tracking-wider">Presets:</span>
          <button
            type="button"
            onClick={() => applyPreset('movie')}
            className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            🍿 Movie Night
          </button>
          <button
            type="button"
            onClick={() => applyPreset('chill')}
            className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            ☕ Chill Hangout
          </button>
          <button
            type="button"
            onClick={() => applyPreset('private')}
            className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            🔒 Private Lounge
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Media Mode & Details */}
        <GlassCard glow="gold" className="space-y-5 border-white/10 bg-white/[0.02]">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-400" />
            1. Select Media Mode
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { type: 'youtube', label: 'YouTube', icon: Tv, desc: 'URL Sync', color: 'text-red-400' },
              { type: 'local', label: 'Local Video', icon: FileVideo, desc: 'Zero Upload P2P', color: 'text-amber-400' },
              { type: 'partyclock', label: 'Party Clock', icon: Clock, desc: 'OTT (Netflix/Prime)', color: 'text-sky-400' },
              { type: 'screen', label: 'Screen Share', icon: Monitor, desc: 'LiveKit WebRTC', color: 'text-emerald-400' },
            ].map((m) => {
              const Icon = m.icon;
              const isSelected = mediaType === m.type;
              return (
                <div
                  key={m.type}
                  onClick={() => setMediaType(m.type as any)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'border-amber-500 bg-amber-500/15 text-white shadow-lg shadow-amber-500/20 ring-1 ring-amber-500/50'
                      : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:bg-white/[0.05] hover:border-white/20'
                  }`}
                >
                  <Icon className={`w-5 h-5 mb-2 ${m.color}`} />
                  <div className="text-xs font-semibold text-white">{m.label}</div>
                  <div className="text-[10px] text-zinc-500">{m.desc}</div>
                </div>
              );
            })}
          </div>

          <Input
            label="Party Name"
            placeholder="e.g. Inception 4K Watch Party"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          {/* Media Details Based on Selection */}
          {mediaType === 'youtube' && (
            <div className="space-y-1.5">
              <Input
                label="YouTube Video URL"
                placeholder="https://www.youtube.com/watch?v=... or leave blank to choose in room"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
              />
              <p className="text-[11px] text-zinc-500">
                You can also search or paste a URL once inside the theater.
              </p>
            </div>
          )}

          {mediaType === 'local' && (
            <div className="space-y-3 pt-1">
              <label className="block text-xs font-medium text-zinc-300">
                Choose Local Video File (Zero Server Upload)
              </label>

              {localFile ? (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
                      <FileVideo className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white truncate max-w-[240px] sm:max-w-md">
                        {localFile.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 flex items-center gap-2 mt-0.5">
                        <span className="font-mono text-amber-400">{formatFileSize(localFile.size)}</span>
                        <span>•</span>
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Ready to play locally
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeLocalFile}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                    title="Change file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-amber-500/30 hover:border-amber-500/60 bg-amber-500/[0.03] hover:bg-amber-500/[0.08] rounded-xl p-6 text-center cursor-pointer transition-all space-y-2 group"
                >
                  <UploadCloud className="w-8 h-8 text-amber-400 mx-auto group-hover:scale-110 transition-transform" />
                  <div className="text-xs font-semibold text-white">
                    Click to browse or drop your movie file here
                  </div>
                  <p className="text-[11px] text-zinc-400 max-w-sm mx-auto">
                    Supports <span className="text-amber-300 font-mono">.MP4, .MKV, .WebM, .MOV</span>.
                    Plays directly from your hard drive with <span className="text-emerald-400 font-semibold">zero server upload</span>.
                  </p>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/ogg,video/quicktime,video/x-matroska,.mkv"
                onChange={handleFileChange}
                className="hidden"
              />

              <Input
                label="Movie / Show Title (for display)"
                placeholder="e.g. Interstellar (2014)"
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
              />
            </div>
          )}

          {mediaType === 'partyclock' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-sky-400" />
                  Universal OTT Synced Clock
                </div>
                <p className="text-[11px] text-sky-300/80">
                  Open Netflix, Prime Video, Disney+, or Crunchyroll on your TV or browser. Our synchronized countdown keeps everyone hitting play on the exact same second.
                </p>
              </div>

              <Input
                label="Movie / Show Title"
                placeholder="e.g. Stranger Things S04E01"
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
              />
            </div>
          )}

          {mediaType === 'screen' && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-emerald-400" />
                LiveKit WebRTC Screen Share
              </div>
              <p className="text-[11px] text-emerald-300/80">
                Stream any browser tab or application window directly to friends with shared system audio and sub-second latency.
              </p>
            </div>
          )}
        </GlassCard>

        {/* Step 2: Permissions & Room Controls */}
        <GlassCard className="space-y-4 border-white/10 bg-white/[0.02]">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-400" />
            2. Host Controls & Security
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Playback Controls</label>
              <select
                value={controlMode}
                onChange={(e) => setControlMode(e.target.value as any)}
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="HOST_ONLY">Host & Co-hosts Only (Recommended)</option>
                <option value="EVERYONE">Everyone Can Play / Pause</option>
                <option value="REQUEST">Request Permission</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Max Participants</label>
              <select
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full rounded-xl bg-black/40 border border-white/10 px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value={4}>Up to 4 friends (Ultra-HD)</option>
                <option value={8}>Up to 8 friends</option>
                <option value={12}>Up to 12 friends (Standard)</option>
                <option value={20}>Up to 20 friends (Party Mode)</option>
              </select>
            </div>
          </div>

          <Input
            label="Room Password (optional)"
            type="password"
            placeholder="Leave empty for open link access"
            icon={<Lock className="w-4 h-4" />}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <div className="flex items-center gap-2.5 pt-1">
            <input
              type="checkbox"
              id="chatEnabled"
              checked={chatEnabled}
              onChange={(e) => setChatEnabled(e.target.checked)}
              className="rounded bg-black/40 border-white/20 text-amber-500 focus:ring-amber-500"
            />
            <label htmlFor="chatEnabled" className="text-xs text-zinc-300 select-none cursor-pointer">
              Enable real-time chat, animated emoji reactions, and polls
            </label>
          </div>
        </GlassCard>

        {/* Submit Button */}
        <Button
          variant="primary"
          size="lg"
          type="submit"
          isLoading={isLoading}
          className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-black font-extrabold shadow-lg shadow-amber-500/25 border border-amber-300/40 rounded-xl flex items-center justify-center gap-2"
        >
          <span>Launch Watch Party Room</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </form>
    </div>
  );
}
