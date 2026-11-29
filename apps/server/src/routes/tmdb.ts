import { Router } from 'express';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();
const TMDB_READ_ACCESS_TOKEN = process.env.TMDB_READ_ACCESS_TOKEN;
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

// Cache map for responses with TTL
const cache = new Map<string, { data: any; expiry: number }>();

async function fetchFromTMDB(endpoint: string, params: Record<string, string> = {}, ttlSec = 600) {
  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null) {
      url.searchParams.append(key, val);
    }
  }

  const cacheKey = url.toString();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiry > Date.now()) {
    return cached.data;
  }

  if (!TMDB_READ_ACCESS_TOKEN) {
    // Return sample mock data if token not configured so dev experience works seamlessly
    return getFallbackTMDBData(endpoint, params);
  }

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${TMDB_READ_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    throw new AppError(res.status, 'TMDB_ERROR', `TMDB API returned ${res.status}: ${res.statusText}`);
  }

  const data = await res.json();
  cache.set(cacheKey, { data, expiry: Date.now() + ttlSec * 1000 });
  return data;
}

// Fallback data for offline/development without API key
function getFallbackTMDBData(endpoint: string, _params: Record<string, string>) {
  const sampleMovies = [
    {
      id: 27205,
      title: 'Inception',
      overview: 'Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets, is offered a chance to regain his old life.',
      poster_path: '/8IB2e4r4oVhHnANbnm7O3Tj6tF8.jpg',
      backdrop_path: '/s3TBrRGB1iav7gFOCNx3H31MoES.jpg',
      vote_average: 8.4,
      vote_count: 36000,
      release_date: '2010-07-15',
      genre_ids: [28, 878, 12],
    },
    {
      id: 157336,
      title: 'Interstellar',
      overview: 'The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel.',
      poster_path: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
      backdrop_path: '/xJHokMbljvjADYdit5fK5VQsXEG.jpg',
      vote_average: 8.4,
      vote_count: 35000,
      release_date: '2014-11-05',
      genre_ids: [12, 18, 878],
    },
    {
      id: 299534,
      title: 'Avengers: Endgame',
      overview: 'After the devastating events of Infinity War, the universe is in ruins. The remaining Avengers assemble to reverse Thanos’ actions.',
      poster_path: '/or06FN3Dka5tukK1e9sl16pB3iy.jpg',
      backdrop_path: '/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg',
      vote_average: 8.3,
      vote_count: 25000,
      release_date: '2019-04-24',
      genre_ids: [12, 878, 28],
    },
    {
      id: 550,
      title: 'Fight Club',
      overview: 'A ticking-time-bomb insomniac and a slippery soap salesman channel primal male aggression into a shocking new form of therapy.',
      poster_path: '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg',
      backdrop_path: '/hZkgoQYus5vegHoetLkCJzb17zJ.jpg',
      vote_average: 8.4,
      vote_count: 29000,
      release_date: '1999-10-15',
      genre_ids: [18],
    },
  ];

  if (endpoint.includes('/trending') || endpoint.includes('/popular') || endpoint.includes('/top_rated')) {
    return {
      page: 1,
      results: sampleMovies,
      total_pages: 5,
      total_results: sampleMovies.length,
    };
  }

  if (endpoint.includes('/movie/')) {
    return {
      ...sampleMovies[0],
      credits: {
        cast: [
          { id: 6193, name: 'Leonardo DiCaprio', character: 'Dom Cobb', profile_path: '/wo2hJpn04vbtmh0B9utCFdsQhxM.jpg' },
          { id: 24045, name: 'Joseph Gordon-Levitt', character: 'Arthur', profile_path: '/4zQ7G16lq4Z8dsm3l9i304Jsd5V.jpg' },
        ],
      },
      similar: { results: sampleMovies.slice(1) },
      videos: { results: [{ key: 'YoHD9XEInc0', site: 'YouTube', type: 'Trailer' }] },
    };
  }

  return { page: 1, results: sampleMovies, total_pages: 1, total_results: sampleMovies.length };
}

// Routes
router.get('/trending/:timeWindow', async (req, res, next) => {
  try {
    const timeWindow = req.params.timeWindow === 'week' ? 'week' : 'day';
    const data = await fetchFromTMDB(`/trending/all/${timeWindow}`, {}, 1800);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/movies/popular', async (req, res, next) => {
  try {
    const page = String(req.query.page || 1);
    const data = await fetchFromTMDB('/movie/popular', { page }, 3600);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/movies/top-rated', async (req, res, next) => {
  try {
    const page = String(req.query.page || 1);
    const data = await fetchFromTMDB('/movie/top_rated', { page }, 3600);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/movies/upcoming', async (req, res, next) => {
  try {
    const page = String(req.query.page || 1);
    const data = await fetchFromTMDB('/movie/upcoming', { page }, 3600);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/movies/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = await fetchFromTMDB(
      `/movie/${id}`,
      { append_to_response: 'credits,similar,videos' },
      86400
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/tv/popular', async (req, res, next) => {
  try {
    const page = String(req.query.page || 1);
    const data = await fetchFromTMDB('/tv/popular', { page }, 3600);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/anime', async (req, res, next) => {
  try {
    const page = String(req.query.page || 1);
    const data = await fetchFromTMDB(
      '/discover/tv',
      {
        with_genres: '16', // Animation
        with_original_language: 'ja',
        sort_by: 'popularity.desc',
        page,
      },
      3600
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/search', async (req, res, next) => {
  try {
    const query = String(req.query.query || '').trim();
    if (!query) {
      return res.json({ results: [], page: 1, total_pages: 0 });
    }
    const page = String(req.query.page || 1);
    const data = await fetchFromTMDB('/search/multi', { query, page }, 600);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/genres/:type', async (req, res, next) => {
  try {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const data = await fetchFromTMDB(`/genre/${type}/list`, {}, 604800);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export { router as tmdbRouter };
