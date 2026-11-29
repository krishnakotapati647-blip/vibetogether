'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Film, User, Lock, Mail, ArrowRight, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [guestName, setGuestName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGuestLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) {
      setError('Please provide a guest nickname');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const res = await api.guestLogin(guestName.trim());
      localStorage.setItem('vt_token', res.token);
      localStorage.setItem('vt_user', JSON.stringify(res.user));
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to login as guest');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      // Sign in simulation / guest fallback if no OAuth server configured
      const res = await api.guestLogin(email.split('@')[0] || 'User');
      localStorage.setItem('vt_token', res.token);
      localStorage.setItem('vt_user', JSON.stringify({ ...res.user, email }));
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center space-x-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Film className="w-5 h-5 text-black" />
            </div>
          </Link>
          <h2 className="text-2xl font-bold text-white tracking-tight">Welcome Back to VibeTogether</h2>
          <p className="text-xs text-zinc-400">Sign in to your account or jump straight in with Instant Guest Access</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
            {error}
          </div>
        )}

        <div className="space-y-4">
          {/* Instant Guest Access Card */}
          <GlassCard glow="gold" className="border-amber-500/30">
            <div className="flex items-center space-x-2 mb-3">
              <UserCheck className="w-5 h-5 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Instant Guest Access (No Password)</h3>
            </div>
            <form onSubmit={handleGuestLogin} className="space-y-3">
              <Input
                label="Choose your Display Name"
                placeholder="e.g. CinemaLover42"
                icon={<User className="w-4 h-4" />}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
              <Button variant="primary" type="submit" isLoading={isLoading} className="w-full">
                Enter as Guest <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </form>
          </GlassCard>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-white/10" />
            <span className="flex-shrink mx-4 text-xs text-[#6b6b80]">Or Sign In with Email</span>
            <div className="flex-grow border-t border-white/10" />
          </div>

          {/* Regular Login Form */}
          <GlassCard>
            <form onSubmit={handleEmailLogin} className="space-y-3">
              <Input
                label="Email Address"
                type="email"
                placeholder="you@example.com"
                icon={<Mail className="w-4 h-4" />}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Input
                label="Password"
                type="password"
                placeholder="••••••••"
                icon={<Lock className="w-4 h-4" />}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Button variant="secondary" type="submit" isLoading={isLoading} className="w-full">
                Sign In
              </Button>
            </form>

            <div className="mt-4 text-center text-xs text-[#a0a0b8]">
              Don&apos;t have an account?{' '}
              <Link href="/signup" className="text-amber-400 hover:underline font-medium">
                Create Account
              </Link>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
