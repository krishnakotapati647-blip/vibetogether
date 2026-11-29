const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

function getAuthHeader(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('vt_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
      ...options.headers,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  // Auth
  guestLogin: (displayName: string) =>
    request<{ user: { id: string; name: string; isGuest: boolean }; token: string }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    }),

  getSocketToken: () =>
    request<{ token: string; expiresIn: number }>('/api/auth/socket-token', {
      method: 'POST',
    }),

  getMe: () =>
    request<{ user: any }>('/api/auth/me'),

  // Rooms
  createRoom: (roomData: {
    name: string;
    visibility?: 'PRIVATE' | 'PUBLIC';
    password?: string;
    maxParticipants?: number;
    controlMode?: 'HOST_ONLY' | 'EVERYONE' | 'REQUEST';
    mediaType?: string;
    mediaTitle?: string;
  }) =>
    request<any>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(roomData),
    }),

  getRoom: (publicId: string) =>
    request<any>(`/api/rooms/${publicId}`),

  joinRoom: (publicId: string, data: { password?: string; displayName?: string }) =>
    request<any>(`/api/rooms/${publicId}/join`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  leaveRoom: (publicId: string) =>
    request<any>(`/api/rooms/${publicId}/leave`, {
      method: 'POST',
    }),

  updateRoom: (publicId: string, settings: any) =>
    request<any>(`/api/rooms/${publicId}`, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),

  endRoom: (publicId: string) =>
    request<any>(`/api/rooms/${publicId}/end`, {
      method: 'POST',
    }),

  getLiveKitToken: (publicId: string) =>
    request<{ token: string; url: string }>(`/api/rooms/${publicId}/livekit-token`, {
      method: 'POST',
    }),

  // TMDB
  getTrending: (timeWindow: 'day' | 'week' = 'day') =>
    request<any>(`/api/tmdb/trending/${timeWindow}`),

  getPopularMovies: (page = 1) =>
    request<any>(`/api/tmdb/movies/popular?page=${page}`),

  getTopRatedMovies: (page = 1) =>
    request<any>(`/api/tmdb/movies/top-rated?page=${page}`),

  getUpcomingMovies: (page = 1) =>
    request<any>(`/api/tmdb/movies/upcoming?page=${page}`),

  getMovieDetails: (id: string | number) =>
    request<any>(`/api/tmdb/movies/${id}`),

  getPopularTV: (page = 1) =>
    request<any>(`/api/tmdb/tv/popular?page=${page}`),

  getAnime: (page = 1) =>
    request<any>(`/api/tmdb/anime?page=${page}`),

  searchTMDB: (query: string, page = 1) =>
    request<any>(`/api/tmdb/search?query=${encodeURIComponent(query)}&page=${page}`),

  // Watchlist
  getWatchlist: () =>
    request<any[]>('/api/watchlist'),

  addToWatchlist: (item: { tmdbId: number; mediaType: string; title: string; posterPath?: string }) =>
    request<any>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify(item),
    }),

  removeFromWatchlist: (id: string) =>
    request<{ success: boolean }>(`/api/watchlist/${id}`, {
      method: 'DELETE',
    }),

  // User Profile & Preferences
  getProfile: () =>
    request<any>('/api/users/profile'),

  updateProfile: (data: { name?: string; username?: string; image?: string }) =>
    request<any>('/api/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getPreferences: () =>
    request<any>('/api/users/preferences'),

  updatePreferences: (data: any) =>
    request<any>('/api/users/preferences', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getHistory: () =>
    request<any[]>('/api/users/history'),
};
