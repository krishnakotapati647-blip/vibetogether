'use client';

import React, { useState, useEffect } from 'react';
import { Settings, Wifi, Mic, Bell, Moon, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';

export default function SettingsPage() {
  const [networkMode, setNetworkMode] = useState('auto');
  const [movieModeMic, setMovieModeMic] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [autoplayTrailers, setAutoplayTrailers] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('vt_prefs');
    if (stored) {
      try {
        const p = JSON.parse(stored);
        if (p.networkMode) setNetworkMode(p.networkMode);
        if (p.movieModeMic !== undefined) setMovieModeMic(p.movieModeMic);
        if (p.notifications !== undefined) setNotifications(p.notifications);
        if (p.autoplayTrailers !== undefined) setAutoplayTrailers(p.autoplayTrailers);
      } catch {
        // ignore
      }
    }
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const prefs = {
      networkMode,
      movieModeMic,
      notifications,
      autoplayTrailers,
    };
    localStorage.setItem('vt_prefs', JSON.stringify(prefs));
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
          <Settings className="w-8 h-8 text-[#7c5cff]" />
          Platform Settings
        </h1>
        <p className="text-xs text-[#a0a0b8]">
          Configure Smart Network Mode, audio preferences, and playback defaults.
        </p>
      </div>

      {saved && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          Settings saved successfully
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Smart Network Mode */}
        <GlassCard glow="purple" className="border-[#7c5cff]/30 space-y-4">
          <div className="flex items-center gap-2">
            <Wifi className="w-5 h-5 text-[#7c5cff]" />
            <h3 className="text-sm font-semibold text-white">Smart Network Mode</h3>
          </div>
          <p className="text-xs text-[#a0a0b8]">
            Controls video stream resolution and WebRTC audio bandwidth based on your internet connection.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                id: 'auto',
                label: 'Auto (Recommended)',
                desc: 'Dynamically adapts resolution based on measured packet loss and RTT.',
              },
              {
                id: 'high',
                label: 'High Quality',
                desc: '720p/1080p video streams with maximum audio fidelity.',
              },
              {
                id: 'balanced',
                label: 'Balanced',
                desc: '540p video with optimized Opus audio and DTX.',
              },
              {
                id: 'datasaver',
                label: 'Data Saver',
                desc: 'Low resolution and audio-only fallback for weak mobile connections.',
              },
            ].map((mode) => (
              <div
                key={mode.id}
                onClick={() => setNetworkMode(mode.id)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  networkMode === mode.id
                    ? 'border-[#7c5cff] bg-[#7c5cff]/15 text-white'
                    : 'border-white/10 bg-white/5 text-[#a0a0b8] hover:bg-white/10'
                }`}
              >
                <div className="text-xs font-semibold text-white">{mode.label}</div>
                <div className="text-[11px] text-[#6b6b80] mt-1 leading-relaxed">{mode.desc}</div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Audio & Mic Mode */}
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#3ea6ff]" />
            <h3 className="text-sm font-semibold text-white">Audio & Voice Calling</h3>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5">
            <div>
              <div className="text-xs font-semibold text-white">Movie-Mode Mic (Push-to-Talk)</div>
              <div className="text-[11px] text-[#6b6b80]">
                Mutes microphone while video is playing. Hold Space bar to speak without TV echo.
              </div>
            </div>
            <input
              type="checkbox"
              checked={movieModeMic}
              onChange={(e) => setMovieModeMic(e.target.checked)}
              className="w-4 h-4 rounded text-[#7c5cff] focus:ring-[#7c5cff]"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5">
            <div>
              <div className="text-xs font-semibold text-white">Chat Notification Sounds</div>
              <div className="text-[11px] text-[#6b6b80]">Play a gentle ping when new messages arrive.</div>
            </div>
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
              className="w-4 h-4 rounded text-[#7c5cff] focus:ring-[#7c5cff]"
            />
          </div>
        </GlassCard>

        <Button variant="primary" size="lg" type="submit" className="w-full">
          Save Settings
        </Button>
      </form>
    </div>
  );
}
