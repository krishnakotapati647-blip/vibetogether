'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Compass,
  Search,
  Star,
  TrendingUp,
  Flame,
  Award,
  Sparkles,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { Input } from '@/components/ui/Input';
import { api } from '@/services/api';

export default function DiscoverPage() {
  const [activeTab, setActiveTab] = useState<'trending' | 'popular' | 'top_rated' | 'upcoming'>('trending');
  const [movies, setMovies] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadCategory(activeTab);
  }, [activeTab]);

  const loadCategory = async (tab: string) => {
    setLoading(true);
    setSearchResults(null);
    try {
      let data;
      if (tab === 'trending') data = await api.getTrending('week');
      else if (tab === 'popular') data = await api.getPopularMovies();
      else if (tab === 'top_rated') data = await api.getTopRatedMovies();
      else data = await api.getUpcomingMovies();

      setMovies(data.results || []);
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setLoading(true);
    try {
      const data = await api.searchTMDB(searchQuery.trim());
      setSearchResults(data.results || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const displayedList = searchResults || movies;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
            <Compass className="w-8 h-8 text-amber-400" />
            Movie Discovery
          </h1>
          <p className="text-xs text-zinc-400">
            Browse movies powered by TMDB metadata. Click any movie to see details or launch a watch party.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2 max-w-md w-full">
          <Input
            placeholder="Search movies, actors, directors..."
            icon={<Search className="w-4 h-4" />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Button variant="primary" type="submit">
            Search
          </Button>
        </form>
      </div>

      {/* Category Tabs */}
      {!searchResults && (
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4">
          {[
            { id: 'trending', label: 'Trending This Week', icon: Flame },
            { id: 'popular', label: 'Most Popular', icon: TrendingUp },
            { id: 'top_rated', label: 'Top Rated Classics', icon: Award },
            { id: 'upcoming', label: 'Upcoming in Theaters', icon: Sparkles },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                  isSelected
                    ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-600 text-black font-extrabold shadow-lg shadow-amber-500/20'
                    : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {searchResults && (
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Search results for &quot;{searchQuery}&quot; ({searchResults.length} found)</span>
          <button
            onClick={() => {
              setSearchQuery('');
              setSearchResults(null);
            }}
            className="text-amber-400 hover:underline"
          >
            Clear Search
          </button>
        </div>
      )}

      {/* Movie Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
            <div key={i} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse border border-white/5" />
          ))}
        </div>
      ) : displayedList.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {displayedList.map((movie) => (
            <Link key={movie.id} href={`/movie/${movie.id}`}>
              <div className="group relative rounded-xl overflow-hidden glass-panel border-white/10 hover:border-amber-500/60 transition-all cursor-pointer h-full flex flex-col">
                <div className="aspect-[2/3] bg-zinc-950 relative overflow-hidden">
                  {movie.poster_path ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
                      alt={movie.title || movie.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                      No Poster
                    </div>
                  )}

                  <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-md text-[10px] font-semibold text-amber-400 flex items-center gap-0.5">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {movie.vote_average ? movie.vote_average.toFixed(1) : '8.0'}
                  </div>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between">
                  <h3 className="text-xs font-semibold text-white truncate group-hover:text-amber-400 transition-colors">
                    {movie.title || movie.name}
                  </h3>
                  <div className="flex items-center justify-between text-[10px] text-[#6b6b80] mt-1">
                    <span>{movie.release_date?.slice(0, 4) || movie.first_air_date?.slice(0, 4) || 'Movie'}</span>
                    <span className="text-[#3ea6ff] group-hover:underline flex items-center gap-0.5">
                      View <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 space-y-3">
          <p className="text-sm text-[#a0a0b8]">No titles found.</p>
        </div>
      )}
    </div>
  );
}
