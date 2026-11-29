import React from 'react';
import Link from 'next/link';
import { Film, Home, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';

export default function NotFound() {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4">
      <GlassCard glow="purple" className="max-w-md w-full text-center p-8 space-y-6 border-[#7c5cff]/30">
        <div className="w-16 h-16 rounded-2xl bg-[#7c5cff]/20 border border-[#7c5cff]/30 flex items-center justify-center mx-auto text-[#7c5cff]">
          <Film className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-5xl font-black text-white tracking-tight">404</h1>
          <h2 className="text-xl font-bold text-white">Scene Not Found</h2>
          <p className="text-xs text-[#a0a0b8]">
            The party room or page you are looking for has either expired, ended, or moved to another dimension.
          </p>
        </div>

        <div className="flex justify-center gap-3">
          <Link href="/">
            <Button variant="primary">
              <Home className="w-4 h-4 mr-2" />
              Return Home
            </Button>
          </Link>
          <Link href="/discover">
            <Button variant="secondary">Browse Movies</Button>
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
