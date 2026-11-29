'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Tv, Star, ArrowRight, Sparkles } from 'lucide-react';
import { api } from '@/services/api';

export default function TVShowsPage() {
  const [shows, setShows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getPopularTV()
      .then((data) => {
        setShows(data.results || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
          <Tv className="w-8 h-8 text-[#3ea6ff]" />
          Popular TV Series
        </h1>
        <p className="text-xs text-[#a0a0b8]">
          Binge-watch the hottest series with friends. Synchronized episodes and instant chat.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
            <div key={i} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse border border-white/5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {shows.map((show) => (
            <Link key={show.id} href={`/movie/${show.id}`}>
              <div className="group relative rounded-xl overflow-hidden glass-panel border-white/10 hover:border-[#3ea6ff]/60 transition-all cursor-pointer h-full flex flex-col">
                <div className="aspect-[2/3] bg-[#0b0f24] relative overflow-hidden">
                  {show.poster_path ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w500${show.poster_path}`}
                      alt={show.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#6b6b80]">
                      No Image
                    </div>
                  )}

                  <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] font-semibold text-amber-400 flex items-center gap-0.5">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {show.vote_average ? show.vote_average.toFixed(1) : '8.2'}
                  </div>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between">
                  <h3 className="text-xs font-semibold text-white truncate group-hover:text-[#3ea6ff] transition-colors">
                    {show.name}
                  </h3>
                  <div className="flex items-center justify-between text-[10px] text-[#6b6b80] mt-1">
                    <span>{show.first_air_date?.slice(0, 4) || 'TV Series'}</span>
                    <span className="text-[#3ea6ff] group-hover:underline flex items-center gap-0.5">
                      Watch <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
