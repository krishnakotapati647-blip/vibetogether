'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sparkles, Star, ArrowRight } from 'lucide-react';
import { api } from '@/services/api';

export default function AnimePage() {
  const [animeList, setAnimeList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAnime()
      .then((data) => {
        setAnimeList(data.results || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
          <Sparkles className="w-8 h-8 text-[#a855f7]" />
          Anime Watch Hub
        </h1>
        <p className="text-xs text-[#a0a0b8]">
          Stream the most popular anime series and films together in real time.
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
          {animeList.map((anime) => (
            <Link key={anime.id} href={`/movie/${anime.id}`}>
              <div className="group relative rounded-xl overflow-hidden glass-panel border-white/10 hover:border-[#a855f7]/60 transition-all cursor-pointer h-full flex flex-col">
                <div className="aspect-[2/3] bg-[#0b0f24] relative overflow-hidden">
                  {anime.poster_path ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w500${anime.poster_path}`}
                      alt={anime.name || anime.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#6b6b80]">
                      No Image
                    </div>
                  )}

                  <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] font-semibold text-amber-400 flex items-center gap-0.5">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {anime.vote_average ? anime.vote_average.toFixed(1) : '8.5'}
                  </div>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between">
                  <h3 className="text-xs font-semibold text-white truncate group-hover:text-[#a855f7] transition-colors">
                    {anime.name || anime.title}
                  </h3>
                  <div className="flex items-center justify-between text-[10px] text-[#6b6b80] mt-1">
                    <span>{anime.first_air_date?.slice(0, 4) || 'Anime'}</span>
                    <span className="text-[#a855f7] group-hover:underline flex items-center gap-0.5">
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
