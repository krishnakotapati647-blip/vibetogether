import React from 'react';
import Link from 'next/link';
import { Film, ShieldCheck, Heart, Sparkles, Tv, Users } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/Button';

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
      <div className="text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#7c5cff] to-[#3ea6ff] flex items-center justify-center mx-auto shadow-xl shadow-[#7c5cff]/30">
          <Film className="w-6 h-6 text-white" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          About VibeTogether
        </h1>
        <p className="text-xs sm:text-sm text-[#a0a0b8] max-w-xl mx-auto">
          An original, real-time cinematic entertainment watch party platform designed for synchronized movie experiences.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <GlassCard glow="purple" className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#7c5cff]" />
            <h3 className="text-base font-bold text-white">Our Mission</h3>
          </div>
          <p className="text-xs text-[#a0a0b8] leading-relaxed">
            Movies and shows are meant to be shared. VibeTogether brings distant friends, families, and communities together in private virtual cinema rooms with zero friction, instant guest access, and real-time synchrony.
          </p>
        </GlassCard>

        <GlassCard glow="blue" className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#3ea6ff]" />
            <h3 className="text-base font-bold text-white">Privacy & Legal Compliance</h3>
          </div>
          <p className="text-xs text-[#a0a0b8] leading-relaxed">
            We never host or distribute copyrighted media files. Local video mode plays directly from each user&apos;s hard drive without server uploads. For commercial streaming services, our Party Clock mode lets everyone play legally on their own subscriptions.
          </p>
        </GlassCard>
      </div>

      <GlassCard className="p-8 space-y-4">
        <h3 className="text-lg font-bold text-white">Technology Stack</h3>
        <p className="text-xs text-[#a0a0b8] leading-relaxed">
          Built with Next.js, React, TypeScript, Tailwind CSS, Node.js, Express, Socket.IO, WebRTC, LiveKit SFU, PostgreSQL, Prisma ORM, and Redis.
        </p>

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-[#6b6b80]">
            Attribution: Metadata & discovery powered by The Movie Database (TMDB).
          </span>
          <Link href="/create">
            <Button variant="primary">Start Watching Together</Button>
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
