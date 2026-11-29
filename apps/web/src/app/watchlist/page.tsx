'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Bookmark, Film, Trash2, PlusCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { api } from '@/services/api';

export default function WatchlistPage() {
  const [watchlist, setWatchlist] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadWatchlist();
  }, []);

  const loadWatchlist = async () => {
    try {
      const items = await api.getWatchlist();
      setWatchlist(items || []);
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await api.removeFromWatchlist(id);
      setWatchlist((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
            <Bookmark className="w-8 h-8 text-[#7c5cff]" />
            My Watchlist
          </h1>
          <p className="text-xs text-[#a0a0b8]">
            Titles you’ve saved to enjoy with friends later.
          </p>
        </div>

        <Link href="/discover">
          <Button variant="primary">
            <PlusCircle className="w-4 h-4 mr-1.5" />
            Discover More Titles
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : watchlist.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
          {watchlist.map((item) => (
            <Link key={item.id} href={`/movie/${item.tmdbId}`}>
              <div className="group relative rounded-xl overflow-hidden glass-panel border-white/10 hover:border-[#7c5cff]/60 transition-all cursor-pointer">
                <div className="aspect-[2/3] bg-[#0b0f24] relative overflow-hidden">
                  {item.posterPath ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w500${item.posterPath}`}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#6b6b80]">
                      No Image
                    </div>
                  )}

                  <button
                    onClick={(e) => handleRemove(item.id, e)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/70 hover:bg-red-500/80 text-white transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3">
                  <h3 className="text-xs font-semibold text-white truncate group-hover:text-[#7c5cff]">
                    {item.title}
                  </h3>
                  <p className="text-[10px] text-[#3ea6ff] mt-0.5">Start Party →</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 space-y-4 glass-panel p-8 max-w-md mx-auto">
          <Bookmark className="w-12 h-12 text-[#6b6b80] mx-auto" />
          <h3 className="text-lg font-bold text-white">Your Watchlist is Empty</h3>
          <p className="text-xs text-[#a0a0b8]">
            Explore our trending movies and TV catalogue to save shows you want to watch.
          </p>
          <Link href="/discover">
            <Button variant="primary">Browse Movies</Button>
          </Link>
        </div>
      )}
    </div>
  );
}
