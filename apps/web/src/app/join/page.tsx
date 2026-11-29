'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Lock, User, ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';

export default function JoinPartyPage() {
  const router = useRouter();
  const [roomId, setRoomId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = roomId.trim().replace(/^.*\/room\//, '');
    if (!cleanId) {
      setError('Please provide a Room ID or Party URL');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // Ensure token or guest login
      let token = localStorage.getItem('vt_token');
      if (!token) {
        const guest = await api.guestLogin(displayName.trim() || 'Party Guest');
        localStorage.setItem('vt_token', guest.token);
        localStorage.setItem('vt_user', JSON.stringify(guest.user));
      }

      // Check if room exists
      await api.getRoom(cleanId);

      // Join room
      await api.joinRoom(cleanId, {
        password: password.trim() || undefined,
        displayName: displayName.trim() || undefined,
      });

      router.push(`/room/${cleanId}`);
    } catch (err: any) {
      setError(err.message || 'Failed to join party. Please check the code.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#3ea6ff]/10 border border-[#3ea6ff]/20 text-xs font-medium text-[#3ea6ff]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Join with Code</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Join a Watch Party</h1>
          <p className="text-xs text-[#a0a0b8]">Enter the 10-character code or full invite URL from your host</p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
            {error}
          </div>
        )}

        <GlassCard glow="blue" className="border-[#3ea6ff]/30">
          <form onSubmit={handleJoin} className="space-y-4">
            <Input
              label="Room Code or Invite URL"
              placeholder="e.g. abc123defg or https://.../room/abc123defg"
              icon={<Users className="w-4 h-4" />}
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              required
            />

            <Input
              label="Your Display Name"
              placeholder="e.g. Alex"
              icon={<User className="w-4 h-4" />}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />

            <Input
              label="Password (if room is private)"
              type="password"
              placeholder="••••••••"
              icon={<Lock className="w-4 h-4" />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Button variant="primary" size="lg" type="submit" isLoading={isLoading} className="w-full">
              Enter Party Room <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>
        </GlassCard>
      </div>
    </div>
  );
}
