'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Sliders, Volume2, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface FriendAudioEntry {
  identity: string;
  displayName: string;
}

interface AudioMixerPopoverProps {
  movieVolume: number;
  onMovieVolumeChange: (vol: number) => void;
  autoDuckEnabled: boolean;
  onAutoDuckChange: (enabled: boolean) => void;
  friends: FriendAudioEntry[];
  friendVolumes: Record<string, number>;
  onFriendVolumeChange: (identity: string, vol: number) => void;
  isDuckingActive: boolean;
}

export function AudioMixerPopover({
  movieVolume,
  onMovieVolumeChange,
  autoDuckEnabled,
  onAutoDuckChange,
  friends,
  friendVolumes,
  onFriendVolumeChange,
  isDuckingActive,
}: AudioMixerPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="glass"
        size="sm"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Audio Mixer"
        className={isDuckingActive ? 'border-amber-400/50 text-amber-300' : ''}
      >
        <Sliders className="w-4 h-4 mr-1.5 text-amber-400" />
        Audio
      </Button>

      {open && (
        <div className="absolute right-0 bottom-full mb-2 w-72 glass-panel border border-white/15 bg-black/95 backdrop-blur-2xl shadow-2xl p-3.5 z-50 space-y-3.5">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              Audio Mixer
            </span>
            {isDuckingActive && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                Ducking Active
              </span>
            )}
          </div>

          {/* Movie Volume */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="movie-volume-slider" className="text-zinc-300 font-medium">
                Movie Volume
              </label>
              <span className="text-amber-400 font-mono">{movieVolume}%</span>
            </div>
            <input
              id="movie-volume-slider"
              type="range"
              min={0}
              max={100}
              value={movieVolume}
              onChange={(e) => onMovieVolumeChange(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Auto-Duck Movie Audio */}
          <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
            <div>
              <span className="block text-[11px] font-medium text-zinc-200">
                Auto-Duck Movie Audio
              </span>
              <span className="block text-[10px] text-zinc-500">
                Lower movie volume when friends speak
              </span>
            </div>
            <input
              type="checkbox"
              checked={autoDuckEnabled}
              onChange={(e) => onAutoDuckChange(e.target.checked)}
              className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
            />
          </label>

          {/* Individual Friend Volumes */}
          <div className="space-y-2 border-t border-white/10 pt-2.5">
            <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              Friend Voice Volumes
            </span>
            {friends.length === 0 ? (
              <p className="text-[10px] text-zinc-500">No remote participants in call yet.</p>
            ) : (
              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {friends.map((f) => {
                  const vol = friendVolumes[f.identity] ?? 100;
                  return (
                    <div key={f.identity} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-zinc-200 truncate max-w-[160px]">{f.displayName}</span>
                        <span className="text-zinc-400 font-mono">{vol}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        aria-label={`Volume for ${f.displayName}`}
                        value={vol}
                        onChange={(e) => onFriendVolumeChange(f.identity, Number(e.target.value))}
                        className="w-full accent-emerald-400 cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
