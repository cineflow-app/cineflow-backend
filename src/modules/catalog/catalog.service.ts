import { env } from '../../config/env.js';

export interface ArchiveMovieItem {
  identifier: string;
  title: string;
  description: string;
  releaseYear: number;
  posterUrl: string;
  backdropUrl: string;
  downloads: number;
  subjects: string[];
  runtimeText: string | null;
}

export interface ArchiveStreamDetail {
  identifier: string;
  title: string;
  description: string;
  releaseYear: number;
  durationSeconds: number;
  posterUrl: string;
  backdropUrl: string;
  streamUrl: string;
  subjects: string[];
  sourceUrl: string;
}

export interface TmdbMovieSummary {
  id: number;
  title: string;
  originalTitle: string;
  overview: string;
  releaseYear: number | null;
  posterUrl: string;
  backdropUrl: string;
  rating: number;
  voteCount: number;
  genreIds: number[];
}

export interface TmdbMovieDetail extends TmdbMovieSummary {
  runtimeSeconds: number;
  genres: { id: number; name: string }[];
  trailerKey: string | null;
  trailerUrl: string | null;
  cast: { id: number; name: string; character: string; profileUrl: string | null }[];
  similar: TmdbMovieSummary[];
}

const ARCHIVE_CATEGORY_QUERIES: Record<string, string> = {
  all: 'collection:(feature_films OR sci_fi_horror OR animationandcartoons OR classic_tv)',
  classic: 'collection:feature_films',
  action: 'collection:feature_films AND (subject:action OR subject:adventure OR subject:western OR subject:war)',
  scifi: 'collection:(sci_fi_horror OR feature_films) AND (subject:"science fiction" OR subject:scifi OR title:space OR title:planet OR title:mars OR title:future)',
  horror: 'collection:(sci_fi_horror OR feature_films) AND (subject:horror OR subject:thriller OR title:dead OR title:vampire OR title:monster OR title:night)',
  animation: 'collection:animationandcartoons',
  comedy: 'collection:feature_films AND (subject:comedy OR subject:slapstick OR subject:chaplin)',
  documentary: 'collection:(feature_films OR documentaries) AND subject:documentary',
};

const ARCHIVE_SAFE_EXCLUSIONS = [
  '-collection:test_collection',
  '-subject:erotica',
  '-subject:adult',
  '-subject:sex',
  '-subject:porn',
  '-subject:nudity',
  '-title:sex',
  '-title:nude',
  '-title:erotic',
  '-title:porn',
];

export const ARCHIVE_HOME_ROWS_CONFIG = [
  { id: 'classic', title: 'Điện Ảnh Kinh Điển Nổi Bật', subtitle: 'Những tác phẩm bất hủ xem Full miễn phí' },
  { id: 'action', title: 'Hành Động & Phiêu Lưu', subtitle: 'Phiêu lưu, viễn tây và hành động kịch tính' },
  { id: 'scifi', title: 'Khoa Học Viễn Tưởng', subtitle: 'Khám phá vũ trụ & tương lai kỳ bí' },
  { id: 'animation', title: 'Hoạt Hình Kinh Điển', subtitle: 'Thế giới hoạt hình giải trí cho mọi lứa tuổi' },
  { id: 'comedy', title: 'Hài Hước & Giải Trí', subtitle: 'Tiếng cười sảng khoái từ những danh hài huyền thoại' },
  { id: 'horror', title: 'Kinh Dị & Bí Ẩn', subtitle: 'Những bộ phim rùng rợn kinh điển đêm khuya' },
] as const;

export const ARCHIVE_CATEGORY_GENRE_MAP: Record<string, { name: string; slug: string }> = {
  classic: { name: 'Kinh điển', slug: 'kinh-dien' },
  action: { name: 'Hành động', slug: 'hanh-dong' },
  scifi: { name: 'Viễn tưởng', slug: 'vien-tuong' },
  horror: { name: 'Kinh dị', slug: 'kinh-di' },
  animation: { name: 'Hoạt hình', slug: 'hoat-hinh' },
  comedy: { name: 'Hài hước', slug: 'hai-huoc' },
  documentary: { name: 'Tài liệu', slug: 'tai-lieu' },
  all: { name: 'Kinh điển', slug: 'kinh-dien' },
};

export function stripHtml(input: unknown): string {
  const raw = Array.isArray(input) ? input.join(' ') : typeof input === 'string' ? input : '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseRuntimeToSeconds(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.min(86400, Math.round(raw));
  }
  const str = String(raw || '').trim();
  if (!str) return 3600;

  // Format HH:MM:SS or MM:SS
  if (/^\d+(:\d{1,2}){1,2}$/.test(str)) {
    const parts = str.split(':').map((n) => Number(n));
    if (parts.length === 3) {
      return Math.max(60, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
    if (parts.length === 2) {
      return Math.max(60, parts[0] * 60 + parts[1]);
    }
  }

  // Format "92 min" or "92 minutes"
  const minMatch = str.match(/(\d+(?:\.\d+)?)\s*(min|minute|phút)/i);
  if (minMatch) {
    return Math.max(60, Math.round(Number(minMatch[1]) * 60));
  }

  // Raw numeric seconds or minutes
  const num = Number(str);
  if (Number.isFinite(num) && num > 0) {
    return num > 300 ? Math.min(86400, Math.round(num)) : Math.round(num * 60);
  }

  return 3600;
}

export function slugifyTitle(title: string, fallback: string): string {
  const base = title
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
  return base.length >= 2 ? base : fallback.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 90);
}

interface ArchiveFileEntry {
  name?: string;
  format?: string;
  size?: string | number;
  length?: string | number;
}

export function pickBestArchiveMp4(files: ArchiveFileEntry[]): ArchiveFileEntry | null {
  const mp4Files = files.filter((f) => {
    const name = (f.name || '').toLowerCase();
    const fmt = (f.format || '').toLowerCase();
    return name.endsWith('.mp4') || fmt.includes('mpeg4') || fmt.includes('h.264');
  });

  if (mp4Files.length === 0) return null;

  const scoreFile = (f: ArchiveFileEntry): number => {
    const name = (f.name || '').toLowerCase();
    const fmt = (f.format || '').toLowerCase();
    let score = 0;
    if (name.endsWith('.mp4')) score += 50;
    if (fmt.includes('h.264') || fmt.includes('mpeg4')) score += 30;
    if (name.includes('_512kb')) score -= 25;
    if (name.includes('sample') || name.includes('trailer') || name.includes('preview')) score -= 40;
    const len = parseRuntimeToSeconds(f.length);
    if (f.length && len > 600) score += 20;
    const size = Number(f.size || 0);
    if (size > 20_000_000 && size < 2_500_000_000) score += 15;
    return score;
  };

  const sorted = [...mp4Files].sort((a, b) => scoreFile(b) - scoreFile(a));
  return sorted[0] || null;
}

function sanitizeArchiveQueryTerm(q: string): string {
  return q.replace(/[:"()[\]{}^~*?\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function searchArchiveMovies(params: {
  q?: string;
  category: string;
  page: number;
  limit: number;
}): Promise<{ movies: ArchiveMovieItem[]; total: number; page: number; totalPages: number }> {
  const baseCollection = ARCHIVE_CATEGORY_QUERIES[params.category] || ARCHIVE_CATEGORY_QUERIES.all;
  const cleanQ = params.q ? sanitizeArchiveQueryTerm(params.q) : '';
  const queryParts = [
    baseCollection,
    'mediatype:movies',
    'format:("MPEG4" OR "h.264")',
    ...ARCHIVE_SAFE_EXCLUSIONS,
  ];
  if (cleanQ) {
    queryParts.push(`(title:(${cleanQ}) OR description:(${cleanQ}) OR subject:(${cleanQ}))`);
  }

  const url = new URL('https://archive.org/advancedsearch.php');
  url.searchParams.set('q', queryParts.join(' AND '));
  url.searchParams.append('fl[]', 'identifier');
  url.searchParams.append('fl[]', 'title');
  url.searchParams.append('fl[]', 'description');
  url.searchParams.append('fl[]', 'year');
  url.searchParams.append('fl[]', 'downloads');
  url.searchParams.append('fl[]', 'subject');
  url.searchParams.append('fl[]', 'runtime');
  url.searchParams.append('sort[]', 'downloads desc');
  url.searchParams.set('rows', String(params.limit));
  url.searchParams.set('page', String(params.page));
  url.searchParams.set('output', 'json');

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: 'application/json', 'User-Agent': 'CineFlow/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Internet Archive trả về lỗi HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    response?: {
      numFound?: number;
      docs?: Array<{
        identifier?: string;
        title?: string | string[];
        description?: string | string[];
        year?: string | number;
        downloads?: number;
        subject?: string | string[];
        runtime?: string | string[];
      }>;
    };
  };

  const numFound = Number(data.response?.numFound || 0);
  const docs = data.response?.docs || [];

  const movies: ArchiveMovieItem[] = docs
    .filter((d) => Boolean(d.identifier))
    .map((d) => {
      const id = String(d.identifier);
      const rawTitle = Array.isArray(d.title) ? d.title[0] : d.title;
      const rawYear = Number(String(d.year || '').slice(0, 4));
      const releaseYear = Number.isFinite(rawYear) && rawYear >= 1900 && rawYear <= 2100 ? rawYear : 1960;
      const rawSubjects = Array.isArray(d.subject)
        ? d.subject
        : typeof d.subject === 'string'
          ? d.subject.split(/[,;]/).map((s) => s.trim())
          : [];
      const runtimeRaw = Array.isArray(d.runtime) ? d.runtime[0] : d.runtime;
      const thumb = `https://archive.org/services/img/${encodeURIComponent(id)}`;

      return {
        identifier: id,
        title: stripHtml(rawTitle) || id,
        description:
          stripHtml(d.description).slice(0, 420) ||
          'Bộ phim kinh điển miễn phí bản quyền công cộng (Public Domain) từ kho lưu trữ Internet Archive.',
        releaseYear,
        posterUrl: thumb,
        backdropUrl: thumb,
        downloads: Number(d.downloads || 0),
        subjects: rawSubjects.filter(Boolean).slice(0, 3),
        runtimeText: runtimeRaw ? String(runtimeRaw) : null,
      };
    });

  return {
    movies,
    total: numFound,
    page: params.page,
    totalPages: Math.min(500, Math.max(1, Math.ceil(numFound / params.limit))),
  };
}

export interface ArchiveHomeRow {
  id: string;
  title: string;
  subtitle: string;
  movies: ArchiveMovieItem[];
}

export async function getArchiveHomeRows(): Promise<{
  rows: ArchiveHomeRow[];
  totalAvailable: number;
}> {
  const results = await Promise.allSettled(
    ARCHIVE_HOME_ROWS_CONFIG.map(async (cfg) => {
      const res = await searchArchiveMovies({
        category: cfg.id,
        page: 1,
        limit: 20,
      });
      return { cfg, res };
    }),
  );

  const seen = new Set<string>();
  const rows: ArchiveHomeRow[] = [];
  let totalAvailable = 0;

  for (const outcome of results) {
    if (outcome.status !== 'fulfilled') continue;
    const { cfg, res } = outcome.value;
    totalAvailable = Math.max(totalAvailable, res.total);
    const uniqueMovies = res.movies.filter((m) => {
      if (seen.has(m.identifier)) return false;
      seen.add(m.identifier);
      return true;
    });
    if (uniqueMovies.length > 0) {
      rows.push({
        id: cfg.id,
        title: cfg.title,
        subtitle: cfg.subtitle,
        movies: uniqueMovies.slice(0, 16),
      });
    }
  }

  return { rows, totalAvailable };
}

export async function getArchiveMovieStream(identifier: string): Promise<ArchiveStreamDetail | null> {
  const url = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: 'application/json', 'User-Agent': 'CineFlow/1.0' },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    metadata?: {
      title?: string | string[];
      description?: string | string[];
      year?: string | number;
      date?: string;
      runtime?: string | string[];
      subject?: string | string[];
    };
    files?: ArchiveFileEntry[];
  };

  if (!data.metadata || !Array.isArray(data.files)) return null;

  const bestFile = pickBestArchiveMp4(data.files);
  if (!bestFile || !bestFile.name) return null;

  const encodedName = bestFile.name
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const streamUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedName}`;
  const thumb = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;

  const rawTitle = Array.isArray(data.metadata.title) ? data.metadata.title[0] : data.metadata.title;
  const yearSource = data.metadata.year || data.metadata.date || '';
  const parsedYear = Number(String(yearSource).slice(0, 4));
  const releaseYear = Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100 ? parsedYear : 1960;

  const durationSeconds = bestFile.length
    ? parseRuntimeToSeconds(bestFile.length)
    : parseRuntimeToSeconds(
        Array.isArray(data.metadata.runtime) ? data.metadata.runtime[0] : data.metadata.runtime,
      );

  const rawSubjects = Array.isArray(data.metadata.subject)
    ? data.metadata.subject
    : typeof data.metadata.subject === 'string'
      ? data.metadata.subject.split(/[,;]/).map((s) => s.trim())
      : [];

  return {
    identifier,
    title: stripHtml(rawTitle) || identifier,
    description:
      stripHtml(data.metadata.description).slice(0, 2800) ||
      'Bộ phim kinh điển miễn phí bản quyền công cộng (Public Domain) được phát trực tiếp từ Internet Archive.',
    releaseYear,
    durationSeconds,
    posterUrl: thumb,
    backdropUrl: thumb,
    streamUrl,
    subjects: rawSubjects.filter(Boolean).slice(0, 5),
    sourceUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
  };
}

// --- TMDB Integration (Optional free API key) ---

export function isTmdbConfigured(): boolean {
  return Boolean(env.TMDB_API_KEY && env.TMDB_API_KEY.trim().length >= 16);
}

async function fetchTmdbJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
  const apiKey = env.TMDB_API_KEY.trim();
  const isV4Bearer = apiKey.length > 60 && apiKey.includes('.');
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }
  if (!isV4Bearer) {
    url.searchParams.set('api_key', apiKey);
  }

  const res = await fetch(url.toString(), {
    signal: AbortSignal.timeout(10_000),
    headers: {
      Accept: 'application/json',
      ...(isV4Bearer ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
  });

  if (!res.ok) {
    throw new Error(`TMDB API trả về lỗi HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

interface RawTmdbMovie {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
}

function mapTmdbMovie(m: RawTmdbMovie): TmdbMovieSummary {
  const year = m.release_date ? Number(m.release_date.slice(0, 4)) : null;
  return {
    id: m.id,
    title: m.title || m.original_title || 'Chưa rõ tên phim',
    originalTitle: m.original_title || m.title || '',
    overview: m.overview || 'Chưa có mô tả tiếng Việt cho bộ phim này.',
    releaseYear: year && Number.isFinite(year) ? year : null,
    posterUrl: m.poster_path
      ? `https://image.tmdb.org/t/p/w500${m.poster_path}`
      : '/images/fallback-poster.svg',
    backdropUrl: m.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}`
      : '/images/fallback-backdrop.svg',
    rating: Number((m.vote_average || 0).toFixed(1)),
    voteCount: m.vote_count || 0,
    genreIds: m.genre_ids || [],
  };
}

export async function discoverTmdbMovies(params: {
  category: 'trending' | 'popular' | 'top_rated' | 'now_playing' | 'upcoming';
  q?: string;
  genreId?: number;
  page: number;
}): Promise<{ movies: TmdbMovieSummary[]; page: number; totalPages: number }> {
  let path = '/trending/movie/week';
  const query: Record<string, string | number | undefined> = {
    language: 'vi-VN',
    page: params.page,
  };

  if (params.q) {
    path = '/search/movie';
    query.query = params.q;
    query.include_adult = 'false';
  } else if (params.genreId) {
    path = '/discover/movie';
    query.with_genres = params.genreId;
    query.sort_by = 'popularity.desc';
  } else {
    const pathMap: Record<typeof params.category, string> = {
      trending: '/trending/movie/week',
      popular: '/movie/popular',
      top_rated: '/movie/top_rated',
      now_playing: '/movie/now_playing',
      upcoming: '/movie/upcoming',
    };
    path = pathMap[params.category];
  }

  const data = await fetchTmdbJson<{
    results?: RawTmdbMovie[];
    page?: number;
    total_pages?: number;
  }>(path, query);

  return {
    movies: (data.results || []).map(mapTmdbMovie),
    page: data.page || params.page,
    totalPages: Math.min(50, data.total_pages || 1),
  };
}

export async function getTmdbMovieDetail(id: number): Promise<TmdbMovieDetail> {
  const data = await fetchTmdbJson<
    RawTmdbMovie & {
      runtime?: number;
      genres?: { id: number; name: string }[];
      videos?: { results?: Array<{ key: string; site: string; type: string; official?: boolean }> };
      credits?: {
        cast?: Array<{ id: number; name: string; character?: string; profile_path?: string | null }>;
      };
      similar?: { results?: RawTmdbMovie[] };
    }
  >(`/movie/${id}`, {
    language: 'vi-VN',
    append_to_response: 'videos,credits,similar',
    include_video_language: 'vi,en,null',
  });

  const videos = data.videos?.results || [];
  const youtubeTrailer =
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
    videos.find((v) => v.site === 'YouTube');

  const base = mapTmdbMovie(data);

  return {
    ...base,
    runtimeSeconds: (data.runtime || 100) * 60,
    genres: data.genres || [],
    trailerKey: youtubeTrailer?.key || null,
    trailerUrl: youtubeTrailer?.key ? `https://www.youtube.com/watch?v=${youtubeTrailer.key}` : null,
    cast: (data.credits?.cast || []).slice(0, 8).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character || '',
      profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
    })),
    similar: (data.similar?.results || []).slice(0, 10).map(mapTmdbMovie),
  };
}
