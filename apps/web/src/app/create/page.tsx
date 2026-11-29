'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Film,
  Lock,
  Users,
  Shield,
  MessageSquare,
  Tv,
  FileVideo,
  Clock,
  Monitor,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';

export default function CreatePartyPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [mediaType, setMediaType] = useState<'youtube' | 'local' | 'partyclock' | 'screen'>('youtube');
  const [mediaTitle, setMediaTitle] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [password, setPassword] = useState('');
  const [controlMode, setControlMode] = useState<'HOST_ONLY' | 'EVERYONE' | 'REQUEST'>('HOST_ONLY');
  const [chatEnabled, setChatEnabled] = useState(true);
  const [maxParticipants, setMaxParticipants] = useState(12);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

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
        sessionStorage.setItem(`room_${room.publicId}_yt`, youtubeUrl.trim());
      }

      router.push(`/room/${room.publicId}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create room');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#7c5cff]/10 border border-[#7c5cff]/20 text-xs font-medium text-[#7c5cff]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Instant Private Room</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Create a Watch Party</h1>
        <p className="text-xs sm:text-sm text-[#a0a0b8]">
          Configure your media mode, host permissions, and invite friends via link or QR code.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Party Details */}
        <GlassCard glow="purple" className="space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-[#7c5cff]" />
            Party Details
          </h3>

          <Input
            label="Party Name"
            placeholder="e.g. Inception Movie Night"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          {/* Media Type Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#a0a0b8]">Select Media Mode</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { type: 'youtube', label: 'YouTube', icon: Tv, desc: 'URL Sync' },
                { type: 'local', label: 'Local File', icon: FileVideo, desc: 'Zero Upload' },
                { type: 'partyclock', label: 'Party Clock', icon: Clock, desc: 'Any OTT' },
                { type: 'screen', label: 'Screen Share', icon: Monitor, desc: 'WebRTC' },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = mediaType === m.type;
                return (
                  <div
                    key={m.type}
                    onClick={() => setMediaType(m.type as any)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#7c5cff] bg-[#7c5cff]/15 text-white shadow-lg shadow-[#7c5cff]/20'
                        : 'border-white/10 bg-white/5 text-[#a0a0b8] hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-5 h-5 mb-2 text-[#7c5cff]" />
                    <div className="text-xs font-semibold text-white">{m.label}</div>
                    <div className="text-[10px] text-[#6b6b80]">{m.desc}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {mediaType === 'youtube' && (
            <Input
              label="YouTube Video URL (optional now, can be loaded in room)"
              placeholder="https://www.youtube.com/watch?v=..."
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
            />
          )}

          {mediaType !== 'youtube' && (
            <Input
              label="Movie / Show Title (for display)"
              placeholder="e.g. Interstellar (2014)"
              value={mediaTitle}
              onChange={(e) => setMediaTitle(e.target.value)}
            />
          )}
        </GlassCard>

        {/* Step 2: Permissions & Security */}
        <GlassCard className="space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#3ea6ff]" />
            Host Permissions & Controls
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#a0a0b8] mb-1.5">Playback Controls</label>
              <select
                value={controlMode}
                onChange={(e) => setControlMode(e.target.value as any)}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-xs text-[#f0f0f5] focus:outline-none focus:border-[#7c5cff]"
              >
                <option value="HOST_ONLY" className="bg-[#0b0f24]">Host & Co-hosts Only (Recommended)</option>
                <option value="EVERYONE" className="bg-[#0b0f24]">Everyone Can Control</option>
                <option value="REQUEST" className="bg-[#0b0f24]">Request Permission</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#a0a0b8] mb-1.5">Max Participants</label>
              <select
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-xs text-[#f0f0f5] focus:outline-none focus:border-[#7c5cff]"
              >
                <option value={4} className="bg-[#0b0f24]">Up to 4 people (Best performance)</option>
                <option value={8} className="bg-[#0b0f24]">Up to 8 people</option>
                <option value={12} className="bg-[#0b0f24]">Up to 12 people (Default)</option>
                <option value={20} className="bg-[#0b0f24]">Up to 20 people</option>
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

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="chatEnabled"
              checked={chatEnabled}
              onChange={(e) => setChatEnabled(e.target.checked)}
              className="rounded bg-white/10 border-white/20 text-[#7c5cff] focus:ring-[#7c5cff]"
            />
            <label htmlFor="chatEnabled" className="text-xs text-[#f0f0f5] select-none cursor-pointer">
              Enable real-time chat, emoji reactions, and polls
            </label>
          </div>
        </GlassCard>

        <Button variant="primary" size="lg" type="submit" isLoading={isLoading} className="w-full">
          Launch Watch Party Room <ArrowRight className="w-5 h-5 ml-2" />
        </Button>
      </form>
    </div>
  );
}
