'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Film,
  Star,
  Clock,
  Calendar,
  Bookmark,
  BookmarkCheck,
  Play,
  PlusCircle,
  Users,
  ArrowLeft,
  Share2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassCard } from '@/components/ui/GlassCard';
import { api } from '@/services/api';

export default function MovieDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const movieId = params.id as string;

  const [movie, setMovie] = useState<any>(null);
  const [inWatchlist, setInWatchlist] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getMovieDetails(movieId)
      .then((data) => {
        setMovie(data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [movieId]);

  const handleStartParty = async () => {
    if (!movie) return;
    try {
      let token = localStorage.getItem('vt_token');
      if (!token) {
        const guest = await api.guestLogin('Party Host');
        localStorage.setItem('vt_token', guest.token);
        localStorage.setItem('vt_user', JSON.stringify(guest.user));
      }

      // If YouTube trailer exists, save it
      const trailerKey = movie.videos?.results?.find((v: any) => v.site === 'YouTube')?.key;
      const room = await api.createRoom({
        name: `${movie.title || movie.name} Watch Party`,
        mediaType: trailerKey ? 'youtube' : 'partyclock',
        mediaTitle: movie.title || movie.name,
      });

      if (trailerKey) {
        sessionStorage.setItem(`room_${room.publicId}_yt`, `https://www.youtube.com/watch?v=${trailerKey}`);
      }

      router.push(`/room/${room.publicId}`);
    } catch (err: any) {
      alert(err.message || 'Failed to create party');
    }
  };

  const handleToggleWatchlist = async () => {
    if (!movie) return;
    try {
      if (!inWatchlist) {
        await api.addToWatchlist({
          tmdbId: movie.id,
          mediaType: 'movie',
          title: movie.title || movie.name,
          posterPath: movie.poster_path,
        });
        setInWatchlist(true);
      } else {
        setInWatchlist(false);
      }
    } catch {
      setInWatchlist(!inWatchlist);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#7c5cff] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-white">Movie Not Found</h2>
        <Button variant="secondary" onClick={() => router.push('/discover')}>
          Back to Discovery
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Back Button */}
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-1.5 text-xs text-[#a0a0b8] hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      {/* Hero Banner Backdrop */}
      <div className="relative rounded-3xl overflow-hidden glass-panel border-white/10 min-h-[420px] flex items-end p-6 sm:p-10">
        {movie.backdrop_path && (
          <div className="absolute inset-0 -z-10">
            <img
              src={`https://image.tmdb.org/t/p/original${movie.backdrop_path}`}
              alt={movie.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#07060d] via-[#07060d]/80 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#07060d] via-[#07060d]/60 to-transparent" />
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-6 items-start md:items-end w-full">
          {/* Poster */}
          <div className="w-32 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl shrink-0 bg-[#0b0f24]">
            {movie.poster_path ? (
              <img
                src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
                alt={movie.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#6b6b80]">No Image</div>
            )}
          </div>

          {/* Details */}
          <div className="space-y-4 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-xs font-semibold text-amber-400 flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {movie.vote_average?.toFixed(1) || '8.4'}
              </span>
              <span className="text-xs text-[#a0a0b8] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {movie.release_date?.slice(0, 4) || '2024'}
              </span>
              {movie.runtime && (
                <span className="text-xs text-[#a0a0b8] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.floor(movie.runtime / 60)}h {movie.runtime % 60}m
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-white">{movie.title || movie.name}</h1>

            <p className="text-xs sm:text-sm text-[#a0a0b8] max-w-2xl leading-relaxed">
              {movie.overview || 'An extraordinary cinematic experience waiting to be shared.'}
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button variant="primary" size="lg" onClick={handleStartParty}>
                <PlusCircle className="w-5 h-5 mr-2" />
                Start Watch Party
              </Button>

              <Button
                variant={inWatchlist ? 'secondary' : 'glass'}
                size="lg"
                onClick={handleToggleWatchlist}
              >
                {inWatchlist ? (
                  <>
                    <BookmarkCheck className="w-5 h-5 mr-2 text-[#7c5cff]" />
                    In Watchlist
                  </>
                ) : (
                  <>
                    <Bookmark className="w-5 h-5 mr-2" />
                    Add to Watchlist
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Cast and Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Cast (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-lg font-bold text-white">Top Cast</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {movie.credits?.cast?.slice(0, 8).map((actor: any) => (
              <GlassCard key={actor.id} className="p-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 overflow-hidden shrink-0">
                  {actor.profile_path ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w185${actor.profile_path}`}
                      alt={actor.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white">
                      {actor.name?.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="truncate">
                  <p className="text-xs font-semibold text-white truncate">{actor.name}</p>
                  <p className="text-[10px] text-[#6b6b80] truncate">{actor.character}</p>
                </div>
              </GlassCard>
            ))}
          </div>
        </div>

        {/* Similar Titles (1 col) */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-white">Similar Movies</h3>
          <div className="space-y-2">
            {movie.similar?.results?.slice(0, 4).map((sim: any) => (
              <Link key={sim.id} href={`/movie/${sim.id}`}>
                <div className="flex items-center gap-3 p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/5">
                  <div className="w-10 h-14 rounded-lg bg-[#0b0f24] overflow-hidden shrink-0">
                    {sim.poster_path && (
                      <img
                        src={`https://image.tmdb.org/t/p/w185${sim.poster_path}`}
                        alt={sim.title}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="truncate">
                    <p className="text-xs font-semibold text-white truncate">{sim.title}</p>
                    <p className="text-[10px] text-[#6b6b80]">★ {sim.vote_average?.toFixed(1) || '8.0'}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
