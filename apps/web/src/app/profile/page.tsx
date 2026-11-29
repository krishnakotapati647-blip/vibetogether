'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { User, Mail, Shield, Film, LogOut, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [name, setName] = useState('');
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('vt_user');
    if (stored) {
      const u = JSON.parse(stored);
      setUser(u);
      setName(u.name || '');
    } else {
      router.push('/login');
    }
  }, [router]);

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const updated = { ...user, name: name.trim() };
    setUser(updated);
    localStorage.setItem('vt_user', JSON.stringify(updated));
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleLogout = () => {
    localStorage.removeItem('vt_token');
    localStorage.removeItem('vt_user');
    router.push('/');
  };

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold text-white">User Profile</h1>
        <Button variant="danger" size="sm" onClick={handleLogout}>
          <LogOut className="w-4 h-4 mr-1.5" />
          Sign Out
        </Button>
      </div>

      <GlassCard glow="purple" className="border-[#7c5cff]/30 p-8 space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#7c5cff] to-[#3ea6ff] flex items-center justify-center text-2xl font-bold text-white shadow-xl shadow-[#7c5cff]/20">
            {name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{name}</h2>
            <p className="text-xs text-[#a0a0b8] flex items-center gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              {user.isGuest ? 'Guest Access Session (24h)' : 'Registered Member'}
            </p>
          </div>
        </div>

        {isSaved && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Profile updated successfully
          </div>
        )}

        <form onSubmit={handleUpdate} className="space-y-4">
          <Input
            label="Display Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            icon={<User className="w-4 h-4" />}
          />

          <Input
            label="User Identifier (ID)"
            value={user.id}
            disabled
            icon={<Shield className="w-4 h-4" />}
            className="opacity-60 cursor-not-allowed"
          />

          <Button variant="primary" type="submit" className="w-full">
            Save Profile Changes
          </Button>
        </form>
      </GlassCard>
    </div>
  );
}
