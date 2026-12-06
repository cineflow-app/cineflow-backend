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

export interface ArchiveQualitySource {
  label: string;
  url: string;
  sizeMb: number;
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
  qualities: ArchiveQualitySource[];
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
  watchProviders?: { name: string; logoUrl: string | null }[];
}

export interface YoutubeMovieItem {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  releaseYear: number;
  durationLabel: string;
  region: 'vn' | 'intl' | 'anime';
  qualityLabel: string;
  posterUrl: string;
  backdropUrl: string;
  embedUrl: string;
  watchUrl: string;
  tags: string[];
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
  '-title:naked',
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
  height?: string | number;
}

export function buildArchiveQualitySources(
  identifier: string,
  files: ArchiveFileEntry[],
): ArchiveQualitySource[] {
  const mp4Files = files.filter((f) => {
    const name = (f.name || '').toLowerCase();
    const fmt = (f.format || '').toLowerCase();
    if (name.includes('sample') || name.includes('trailer') || name.includes('preview')) return false;
    return name.endsWith('.mp4') || fmt.includes('mpeg4') || fmt.includes('h.264');
  });

  const mapped = mp4Files
    .filter((f): f is ArchiveFileEntry & { name: string } => Boolean(f.name))
    .map((f) => {
      const encodedName = f.name
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      const url = `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedName}`;
      const sizeMb = Math.round(Number(f.size || 0) / (1024 * 1024));
      const h = Number(f.height || 0);
      const is512 = f.name.toLowerCase().includes('_512kb');
      let label = 'Bản chuẩn';
      if (h >= 1000) label = '1080p Full HD';
      else if (h >= 700) label = '720p HD';
      else if (is512) label = 'Tiết kiệm (Tải nhanh)';
      else if (sizeMb > 700) label = 'Bản HD Gốc';
      else if (h > 0) label = `${h}p`;

      return { label, url, sizeMb, height: h, is512 };
    })
    .sort((a, b) => b.height - a.height || b.sizeMb - a.sizeMb);

  // Deduplicate by label (keep highest quality per label)
  const seen = new Set<string>();
  const unique: ArchiveQualitySource[] = [];
  for (const item of mapped) {
    const key = `${item.label}:${item.sizeMb}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({
      label: item.sizeMb > 0 ? `${item.label} (${item.sizeMb}MB)` : item.label,
      url: item.url,
      sizeMb: item.sizeMb,
    });
  }
  return unique.slice(0, 4);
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
    // Prefer web-optimized MP4 sizes (20MB - 800MB) for fast startup; penalize huge >1.2GB raw files
    if (size > 20_000_000 && size <= 800_000_000) score += 20;
    else if (size > 1_200_000_000) score -= 20;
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
    'format:("Item Tile" OR "Thumbnail" OR "JPEG")',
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
      const cleanTitle = stripHtml(rawTitle) || id;
      const posterParams = new URLSearchParams({
        id,
        title: cleanTitle.slice(0, 80),
        year: String(releaseYear),
      });
      const thumb = `/api/catalog/poster?${posterParams.toString()}`;

      return {
        identifier: id,
        title: cleanTitle,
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
  const rawTitle = Array.isArray(data.metadata.title) ? data.metadata.title[0] : data.metadata.title;
  const yearSource = data.metadata.year || data.metadata.date || '';
  const parsedYear = Number(String(yearSource).slice(0, 4));
  const releaseYear = Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100 ? parsedYear : 1960;
  const cleanTitle = stripHtml(rawTitle) || identifier;
  const posterParams = new URLSearchParams({
    id: identifier,
    title: cleanTitle.slice(0, 80),
    year: String(releaseYear),
  });
  const thumb = `/api/catalog/poster?${posterParams.toString()}`;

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

  const qualities = buildArchiveQualitySources(identifier, data.files);

  return {
    identifier,
    title: cleanTitle,
    description:
      stripHtml(data.metadata.description).slice(0, 2800) ||
      'Bộ phim kinh điển miễn phí bản quyền công cộng (Public Domain) được phát trực tiếp từ Internet Archive.',
    releaseYear,
    durationSeconds,
    posterUrl: thumb,
    backdropUrl: thumb,
    streamUrl,
    qualities,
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
  category: 'trending' | 'popular' | 'top_rated' | 'now_playing' | 'upcoming' | 'vietnam';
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
  } else if (params.category === 'vietnam') {
    path = '/discover/movie';
    query.with_original_language = 'vi';
    query.sort_by = 'popularity.desc';
    query.include_adult = 'false';
    if (params.genreId) query.with_genres = params.genreId;
  } else if (params.genreId) {
    path = '/discover/movie';
    query.with_genres = params.genreId;
    query.sort_by = 'popularity.desc';
  } else {
    const pathMap: Record<Exclude<typeof params.category, 'vietnam'>, string> = {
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
      'watch/providers'?: {
        results?: Record<
          string,
          { flatrate?: Array<{ provider_name: string; logo_path?: string | null }> }
        >;
      };
    }
  >(`/movie/${id}`, {
    language: 'vi-VN',
    append_to_response: 'videos,credits,similar,watch/providers',
    include_video_language: 'vi,en,null',
  });

  const videos = data.videos?.results || [];
  const youtubeTrailer =
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
    videos.find((v) => v.site === 'YouTube');

  const vnProviders =
    data['watch/providers']?.results?.VN?.flatrate ||
    data['watch/providers']?.results?.US?.flatrate ||
    [];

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
    watchProviders: vnProviders.slice(0, 5).map((p) => ({
      name: p.provider_name,
      logoUrl: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null,
    })),
  };
}

// --- Smart Multi-Source Poster Resolver (Archive -> Wikipedia -> Unique Starlight SVG) ---

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapPosterTitle(title: string, maxCharsPerLine = 16, maxLines = 3): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxCharsPerLine);
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.length > 0 ? lines : ['CineFlow'];
}

export function generateStarlightPosterSvg(title: string, year?: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }

  const palettes = [
    ['#0c2754', '#061229', '#38bdf8', '#bae6fd'],
    ['#1e1b4b', '#070b24', '#818cf8', '#c7d2fe'],
    ['#0f2e3a', '#04121c', '#2dd4bf', '#99f6e4'],
    ['#2c1638', '#09071a', '#c084fc', '#e9d5ff'],
    ['#102847', '#050d1e', '#60a5fa', '#dbeafe'],
  ];
  const [c1, c2, accent, light] = palettes[hash % palettes.length];
  const lines = wrapPosterTitle(title);
  const startY = 300 - (lines.length - 1) * 22;

  const textLines = lines
    .map(
      (line, idx) =>
        `<text x="200" y="${startY + idx * 44}" text-anchor="middle" fill="#f8fafc" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="30" font-weight="800" letter-spacing="0.5">${escapeXml(line)}</text>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="100%" stop-color="${c2}" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="32%" r="46%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#bg)" />
  <rect width="400" height="600" fill="url(#glow)" />
  <circle cx="200" cy="175" r="78" fill="none" stroke="${light}" stroke-opacity="0.22" stroke-width="1.5" />
  <circle cx="200" cy="175" r="52" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5" />
  <polygon points="188,154 224,175 188,196" fill="${light}" fill-opacity="0.92" />
  <circle cx="68" cy="96" r="2" fill="${light}" opacity="0.8" />
  <circle cx="328" cy="118" r="2.5" fill="${light}" opacity="0.7" />
  <circle cx="92" cy="488" r="1.8" fill="${light}" opacity="0.65" />
  <circle cx="312" cy="462" r="2" fill="${light}" opacity="0.85" />
  <rect x="28" y="28" width="344" height="544" rx="22" fill="none" stroke="${light}" stroke-opacity="0.16" stroke-width="1.5" />
  ${textLines}
  ${
    year
      ? `<rect x="155" y="458" width="90" height="32" rx="16" fill="${accent}" fill-opacity="0.18" stroke="${light}" stroke-opacity="0.35" />
  <text x="200" y="479" text-anchor="middle" fill="${light}" font-family="system-ui, sans-serif" font-size="15" font-weight="700">${escapeXml(year)}</text>`
      : ''
  }
  <text x="200" y="538" text-anchor="middle" fill="${light}" fill-opacity="0.65" font-family="system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="3">CINEFLOW ARCHIVE</text>
</svg>`;
}

export async function resolveSmartPoster(params: {
  id?: string;
  title?: string;
  year?: string;
}): Promise<{ buffer: Buffer; contentType: string }> {
  // 1. Try real Internet Archive thumbnail
  if (params.id && /^[A-Za-z0-9._-]+$/.test(params.id)) {
    try {
      const res = await fetch(`https://archive.org/services/img/${encodeURIComponent(params.id)}`, {
        signal: AbortSignal.timeout(3500),
        headers: { 'User-Agent': 'CineFlow/2.0' },
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.startsWith('image/')) {
        const arr = Buffer.from(await res.arrayBuffer());
        // Reject tiny blank/placeholder images
        if (arr.byteLength > 2500) {
          return { buffer: arr, contentType: ct.split(';')[0] };
        }
      }
    } catch {
      // Fall through to Wikipedia
    }
  }

  // 2. Fallback to Wikipedia REST API (free, no key) for real movie poster
  if (params.title && params.title.trim().length >= 2) {
    try {
      const clean = params.title
        .replace(/\(\d{4}\)/g, '')
        .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        clean.replace(/\s+/g, '_'),
      )}`;
      const wikiRes = await fetch(wikiUrl, {
        signal: AbortSignal.timeout(3000),
        headers: { Accept: 'application/json', 'User-Agent': 'CineFlow/2.0' },
      });
      if (wikiRes.ok) {
        const wikiData = (await wikiRes.json()) as {
          thumbnail?: { source?: string };
        };
        const imgUrl = wikiData.thumbnail?.source;
        if (imgUrl && imgUrl.startsWith('https://')) {
          const imgRes = await fetch(imgUrl, {
            signal: AbortSignal.timeout(3000),
            headers: { 'User-Agent': 'CineFlow/2.0' },
          });
          const ct = imgRes.headers.get('content-type') || '';
          if (imgRes.ok && ct.startsWith('image/')) {
            const arr = Buffer.from(await imgRes.arrayBuffer());
            if (arr.byteLength > 2000) {
              return { buffer: arr, contentType: ct.split(';')[0] };
            }
          }
        }
      }
    } catch {
      // Fall through to Starlight SVG
    }
  }

  // 3. Guaranteed unique Starlight Poster SVG
  const svg = generateStarlightPosterSvg(params.title || params.id || 'CineFlow', params.year);
  return {
    buffer: Buffer.from(svg, 'utf-8'),
    contentType: 'image/svg+xml; charset=utf-8',
  };
}

// --- Official Embeddable YouTube Full HD Catalog (Vietnamese & International New Releases) ---

export function isYoutubeConfigured(): boolean {
  return Boolean(env.YOUTUBE_API_KEY && env.YOUTUBE_API_KEY.length >= 16);
}

function buildYoutubeMovieItem(input: {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  releaseYear: number;
  durationLabel: string;
  region: 'vn' | 'intl' | 'anime';
  qualityLabel: string;
  tags: string[];
}): YoutubeMovieItem {
  return {
    ...input,
    posterUrl: `https://i.ytimg.com/vi/${input.videoId}/hqdefault.jpg`,
    backdropUrl: `https://i.ytimg.com/vi/${input.videoId}/maxresdefault.jpg`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${input.videoId}?rel=0&modestbranding=1&playsinline=1`,
    watchUrl: `https://www.youtube.com/watch?v=${input.videoId}`,
  };
}

export const CURATED_YOUTUBE_MOVIES: YoutubeMovieItem[] = [
  // Official Vietnamese Complete Full Episodes / Web-Dramas (42-50 min each, verified embeddable)
  buildYoutubeMovieItem({
    videoId: 'Lz8nvVp3MNE',
    title: 'Bố Già — Tập 1 (Full HD Chính Chủ)',
    description:
      'Câu chuyện gia đình bình dị nhưng đầy cảm xúc về ông Ba Sang — người cha hết lòng vì con cái giữa xóm lao động Sài Gòn. Bản đầy đủ 48 phút phát hành chính thức trên Trấn Thành Town.',
    channelTitle: 'TRẤN THÀNH TOWN',
    releaseYear: 2020,
    durationLabel: '48 phút • Full',
    region: 'vn',
    qualityLabel: 'Full HD 1080p',
    tags: ['Việt Nam', 'Gia đình', 'Hài kịch', 'Trọn tập'],
  }),
  buildYoutubeMovieItem({
    videoId: 'JHLMP_iQWGo',
    title: 'Hẻm Cụt — Tập 1: Tiếng Lành Đồn Xa (Full)',
    description:
      'Những tình huống dở khóc dở cười của xóm hẻm nhỏ Sài Gòn ngày cận Tết với Trấn Thành, Lê Giang, Dương Lâm, Quốc Khánh. Bản đầy đủ 44 phút.',
    channelTitle: 'TRẤN THÀNH TOWN',
    releaseYear: 2022,
    durationLabel: '44 phút • Full',
    region: 'vn',
    qualityLabel: 'Full HD 1080p',
    tags: ['Việt Nam', 'Hài Tết', 'Trọn tập'],
  }),
  buildYoutubeMovieItem({
    videoId: 'xPrIFCTHicw',
    title: 'Hẻm Cụt — Tập 2: Người Văn Minh (Full)',
    description:
      'Tiếp nối câu chuyện xóm hẻm ngày giáp Tết khi mọi hiểu lầm và tin đồn bắt đầu đẩy cao trào hài hước lẫn sâu lắng. Bản đầy đủ 42 phút.',
    channelTitle: 'TRẤN THÀNH TOWN',
    releaseYear: 2022,
    durationLabel: '42 phút • Full',
    region: 'vn',
    qualityLabel: 'Full HD 1080p',
    tags: ['Việt Nam', 'Hài Tết', 'Trọn tập'],
  }),
  buildYoutubeMovieItem({
    videoId: 'vLfB38iI2lA',
    title: 'Hẻm Cụt — Tập 3: Gia Đình, Gia Đình (Full)',
    description:
      'Những góc khuất tình thân dần được hé mở giữa tiếng cười và nước mắt trong xóm nhỏ Sài Gòn. Bản đầy đủ 46 phút.',
    channelTitle: 'TRẤN THÀNH TOWN',
    releaseYear: 2022,
    durationLabel: '46 phút • Full',
    region: 'vn',
    qualityLabel: 'Full HD 1080p',
    tags: ['Việt Nam', 'Gia đình', 'Trọn tập'],
  }),
  buildYoutubeMovieItem({
    videoId: '7_yp7PhN-HM',
    title: 'Chủ Tịch Giao Hàng — Tập 1 (Full HD)',
    description:
      'Hành trình bất ngờ của chàng shipper nghèo bỗng trở thành chủ tịch một tập đoàn lớn, quy tụ Trường Giang, Tiểu Vy, Đại Nghĩa, Hồng Đào. Bản đầy đủ 45 phút.',
    channelTitle: 'Trường Giang Official',
    releaseYear: 2022,
    durationLabel: '45 phút • Full',
    region: 'vn',
    qualityLabel: 'Full HD 1080p',
    tags: ['Việt Nam', 'Tình cảm', 'Hài hước', 'Trọn tập'],
  }),

  // Official Licensed International FULL-LENGTH FEATURE MOVIES (85-110 min, Full HD, verified embeddable)
  buildYoutubeMovieItem({
    videoId: 'iD-oyqbKW4k',
    title: '100 Degrees Below Zero (Phim Lẻ Trọn Bộ)',
    description:
      'Thảm họa băng hà bất ngờ ập xuống châu Âu chỉ trong 24 giờ khi hàng loạt núi lửa phun trào che kín bầu trời. Một gia đình phải chạy đua sinh tử giữa cái lạnh âm 100 độ.',
    channelTitle: 'Movie Central',
    releaseYear: 2026,
    durationLabel: '89 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Viễn tưởng', 'Thảm họa', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'gMfaCQFhSMY',
    title: 'Vanished Without a Trace (Phim Lẻ Trọn Bộ)',
    description:
      'Dựa trên vụ án có thật gây chấn động: 26 học sinh cùng tài xế xe buýt mất tích bí ẩn giữa ban ngày, mở ra cuộc truy tìm nghẹt thở từng phút.',
    channelTitle: 'Movie Central',
    releaseYear: 2026,
    durationLabel: '92 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Hình sự', 'Tâm lý', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'ra0vF8YSvps',
    title: 'Rendel: Dark Vengeance (Phim Lẻ Trọn Bộ)',
    description:
      'Siêu anh hùng bóng đêm Rendel đơn độc đối đầu tổ chức tội phạm VALA trong màn báo thù hành động mãn nhãn kéo dài trọn bộ 105 phút.',
    channelTitle: 'Popcornflix',
    releaseYear: 2024,
    durationLabel: '105 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Hành động', 'Siêu anh hùng', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'bopJV_Xk_Ls',
    title: "A Birder's Guide to Everything (Phim Lẻ Trọn Bộ)",
    description:
      'Chuyến phiêu lưu hài hước và ấm áp của nhóm bạn trẻ đi tìm loài chim huyền thoại cùng sự góp mặt của nam tài tử đoạt giải Oscar Ben Kingsley.',
    channelTitle: 'Popcornflix',
    releaseYear: 2024,
    durationLabel: '86 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Hài hước', 'Phiêu lưu', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'NG4UEfI2qes',
    title: 'Fever — Cơn Sốt Bí Ẩn (Phim Lẻ Trọn Bộ)',
    description:
      'Bức tranh tâm lý giật gân đầy bí ẩn với sự tham gia của Teri Hatcher và Henry Thomas xoay quanh những bí mật đen tối trong một khu chung cư cũ.',
    channelTitle: 'Popcornflix',
    releaseYear: 2024,
    durationLabel: '95 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Kinh dị', 'Bí ẩn', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'wgBnLO4Pnb0',
    title: 'Saturn 3 — Trạm Không Gian Sao Thổ (Trọn Bộ)',
    description:
      'Tác phẩm khoa học viễn tưởng kinh điển với Kirk Douglas và Farrah Fawcett: hai nhà khoa học trên vệ tinh Sao Thổ phải chiến đấu sinh tồn trước một robot sát thủ mất kiểm soát.',
    channelTitle: 'Popcornflix',
    releaseYear: 2024,
    durationLabel: '88 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Viễn tưởng', 'Hành động', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'ux_qLt4mpZs',
    title: 'False Profits (Phim Lẻ Trọn Bộ)',
    description:
      'Bộ phim chính kịch kịch tính phơi bày những góc khuất tài chính và tham vọng đằng sau ánh hào quang sân khấu.',
    channelTitle: 'Maverick Movies',
    releaseYear: 2026,
    durationLabel: '91 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Chính kịch', 'Trọn bộ'],
  }),
  buildYoutubeMovieItem({
    videoId: 'Cyb1Bdvll4A',
    title: 'Through Sickness and Hell (Phim Lẻ Trọn Bộ)',
    description:
      'Câu chuyện giật gân đầy căng thẳng về một nữ cảnh sát phải tìm cách thoát khỏi vòng vây nguy hiểm ngay trong chính ngôi nhà của mình.',
    channelTitle: 'Maverick Movies',
    releaseYear: 2026,
    durationLabel: '90 phút • Full Movie',
    region: 'intl',
    qualityLabel: 'Full HD 1080p',
    tags: ['Quốc tế', 'Giật gân', 'Hình sự', 'Trọn bộ'],
  }),
];

export interface YoutubeRssChannel {
  channelId: string;
  name: string;
  region: 'vn' | 'intl' | 'anime';
  tags: string[];
  requireFullMovieTitle?: boolean;
  requireFullAnimeEpisode?: boolean;
}

export const YOUTUBE_RSS_CHANNELS: YoutubeRssChannel[] = [
  // Official Licensed Anime Vietnam & Asia Channels (Full HD Vietsub / Engsub Episodes!)
  {
    channelId: 'UC7HSkveUtUDfvHoqzAk4Qmg',
    name: 'Ani-One Vietnam',
    region: 'anime',
    tags: ['Anime', 'Vietsub', 'Full HD'],
    requireFullAnimeEpisode: true,
  },
  {
    channelId: 'UCott96qGP5ADmsB_yNQMvDA',
    name: 'Muse Việt Nam',
    region: 'anime',
    tags: ['Anime', 'Vietsub', 'Full HD'],
    requireFullAnimeEpisode: true,
  },
  {
    channelId: 'UCGbshtvS9t-8CW11W7TooQg',
    name: 'Muse Asia',
    region: 'anime',
    tags: ['Anime', 'Full HD', 'Chính chủ'],
    requireFullAnimeEpisode: true,
  },
  // Official Licensed International FULL-LENGTH FEATURE FILM Channels (85-120 min movies only!)
  {
    channelId: 'UCVFYikepF-avelvuIaQ_lHA',
    name: 'Popcornflix',
    region: 'intl',
    tags: ['Quốc tế', 'Hollywood Full Movie', 'Full HD'],
    requireFullMovieTitle: true,
  },
  {
    channelId: 'UC8IHAQMuiJdY6ALuhG7iU8Q',
    name: 'FilmRise Movies',
    region: 'intl',
    tags: ['Quốc tế', 'FilmRise Full Movie', 'Full HD'],
    requireFullMovieTitle: true,
  },
  {
    channelId: 'UCpHaAKu74UHvcYCi2g_PvBQ',
    name: 'Shout! Studios',
    region: 'intl',
    tags: ['Quốc tế', 'Shout! Full Movie', 'Full HD'],
    requireFullMovieTitle: true,
  },
  {
    channelId: 'UC2u3R3pjOiPZu4LtTlKkxdw',
    name: 'Maverick Movies',
    region: 'intl',
    tags: ['Quốc tế', 'Phim Mới Trọn Bộ', 'Full HD'],
    requireFullMovieTitle: true,
  },
  {
    channelId: 'UCGBzBkV-MinlBvHBzZawfLQ',
    name: 'Movie Central',
    region: 'intl',
    tags: ['Quốc tế', 'Phim Lẻ Trọn Bộ', 'Full HD'],
    requireFullMovieTitle: true,
  },
];

const NON_FULL_MOVIE_PATTERN =
  /(#shorts\b|\bshort film\b|\btrailer\b|\bteaser\b|\bpreview\b|\bpv\b|\bdance\b|\bbehind the scenes\b|\bmaking of\b|\brecap\b|\bhighlight\b|khoảnh khắc nổi bật|\bclip\b|\bopening\b|\bending\b|\bon live\b|\[\d+\])/i;

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseYoutubeAtomFeed(
  xml: string,
  channel: YoutubeRssChannel,
): YoutubeMovieItem[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const items: YoutubeMovieItem[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/);
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    if (!idMatch || !titleMatch) continue;

    const videoId = idMatch[1];
    const title = decodeXmlEntities(titleMatch[1]);
    // Strictly reject short films, previews, trailers, PVs, highlights, dance clips, and partial excerpt clips
    if (NON_FULL_MOVIE_PATTERN.test(title)) continue;
    if (channel.requireFullMovieTitle && !/\bfull\b[\w\s-]{0,30}\bmovie\b/i.test(title)) {
      continue;
    }
    if (
      channel.requireFullAnimeEpisode &&
      !/(tập\s*\d+|\bepisode\s*\d+|\bep\.?\s*\d+|trọn bộ|\bfull\s*movie\b)/i.test(title)
    ) {
      continue;
    }

    const pubMatch = entry.match(/<published>(\d{4})-/);
    const descMatch = entry.match(/<media:description>([\s\S]*?)<\/media:description>/);
    const authorMatch = entry.match(/<author>\s*<name>([\s\S]*?)<\/name>/);

    const releaseYear = pubMatch ? Number(pubMatch[1]) : new Date().getFullYear();
    const rawDesc = descMatch ? decodeXmlEntities(descMatch[1]) : '';
    const description =
      rawDesc.slice(0, 320) ||
      (channel.region === 'anime'
        ? `Anime bản quyền phát sóng chính thức trên kênh ${channel.name} với chất lượng Full HD 1080p.`
        : `Phim lẻ trọn bộ phát hành bản quyền miễn phí trên kênh ${channel.name} với chất lượng Full HD.`);

    items.push(
      buildYoutubeMovieItem({
        videoId,
        title,
        description,
        channelTitle: authorMatch ? decodeXmlEntities(authorMatch[1]) : channel.name,
        releaseYear,
        durationLabel: channel.region === 'anime' ? 'Tập Full • HD' : 'Full Movie',
        region: channel.region,
        qualityLabel: channel.region === 'anime' ? 'Anime Full HD' : 'Full HD 1080p',
        tags: channel.tags,
      }),
    );
  }

  return items;
}

async function fetchYoutubeRssMovies(
  region: 'all' | 'vn' | 'intl' | 'anime',
): Promise<YoutubeMovieItem[]> {
  const targetChannels = YOUTUBE_RSS_CHANNELS.filter(
    (c) => region === 'all' || c.region === region,
  );

  const results = await Promise.allSettled(
    targetChannels.map(async (channel) => {
      const res = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`,
        {
          signal: AbortSignal.timeout(4500),
          headers: { 'User-Agent': 'CineFlow/2.0' },
        },
      );
      if (!res.ok) return [];
      const xml = await res.text();
      return parseYoutubeAtomFeed(xml, channel).slice(0, 8);
    }),
  );

  // Interleave channels so the feed has rich variety across channels
  const buckets: YoutubeMovieItem[][] = results
    .filter((r): r is PromiseFulfilledResult<YoutubeMovieItem[]> => r.status === 'fulfilled')
    .map((r) => r.value);

  const interleaved: YoutubeMovieItem[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));

  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of buckets) {
      const item = bucket[i];
      if (item && !seen.has(item.videoId)) {
        seen.add(item.videoId);
        interleaved.push(item);
      }
    }
  }

  return interleaved;
}

export async function searchYoutubeMovies(params: {
  region: 'all' | 'vn' | 'intl' | 'anime';
  q?: string;
  limit: number;
}): Promise<{
  configured: boolean;
  source: 'youtube-api' | 'youtube-rss' | 'curated';
  movies: YoutubeMovieItem[];
}> {
  const filterByQuery = (list: YoutubeMovieItem[]) => {
    const queryLower = (params.q || '').trim().toLowerCase();
    return list.filter((item) => {
      if (params.region !== 'all' && item.region !== params.region) return false;
      if (!queryLower) return true;
      return (
        item.title.toLowerCase().includes(queryLower) ||
        item.description.toLowerCase().includes(queryLower) ||
        item.channelTitle.toLowerCase().includes(queryLower) ||
        item.tags.some((t) => t.toLowerCase().includes(queryLower))
      );
    });
  };

  if (isYoutubeConfigured()) {
    try {
      const defaultQuery =
        params.region === 'vn'
          ? 'phim việt nam full hd official web drama'
          : params.region === 'intl'
            ? 'official full movie sci-fi short film 4k'
            : 'official full movie 4k hd';

      const url = new URL('https://www.googleapis.com/youtube/v3/search');
      url.searchParams.set('part', 'snippet');
      url.searchParams.set('type', 'video');
      url.searchParams.set('videoEmbeddable', 'true');
      url.searchParams.set('safeSearch', 'strict');
      url.searchParams.set('videoDuration', 'long');
      url.searchParams.set('maxResults', String(Math.min(20, params.limit)));
      url.searchParams.set('q', params.q?.trim() || defaultQuery);
      if (params.region === 'vn') {
        url.searchParams.set('regionCode', 'VN');
        url.searchParams.set('relevanceLanguage', 'vi');
      }
      url.searchParams.set('key', env.YOUTUBE_API_KEY);

      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`YouTube API HTTP ${res.status}`);

      const data = (await res.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            description?: string;
            channelTitle?: string;
            publishedAt?: string;
          };
        }>;
      };

      const liveItems: YoutubeMovieItem[] = (data.items || [])
        .filter((it) => Boolean(it.id?.videoId))
        .map((it) => {
          const videoId = it.id!.videoId!;
          const year = Number(it.snippet?.publishedAt?.slice(0, 4)) || new Date().getFullYear();
          return buildYoutubeMovieItem({
            videoId,
            title: stripHtml(it.snippet?.title || 'Phim YouTube Full HD'),
            description: stripHtml(it.snippet?.description || 'Phim phát hành công khai trên YouTube.'),
            channelTitle: it.snippet?.channelTitle || 'YouTube Official',
            releaseYear: year,
            durationLabel: 'Full HD',
            region:
            params.region === 'vn' ? 'vn' : params.region === 'anime' ? 'anime' : 'intl',
            qualityLabel: 'Full HD 1080p',
            tags: params.region === 'vn' ? ['Việt Nam', 'YouTube Official'] : ['Quốc tế', 'Full HD'],
          });
        });

      if (liveItems.length > 0) {
        return { configured: true, source: 'youtube-api', movies: liveItems.slice(0, params.limit) };
      }
    } catch {
      // Fall through to zero-key official RSS feeds
    }
  }

  // Zero-key Official YouTube Channel RSS Feeds + Curated verified fallback
  const rssItems = await fetchYoutubeRssMovies(params.region);
  const seen = new Set<string>();
  const merged: YoutubeMovieItem[] = [];

  for (const item of [...rssItems, ...CURATED_YOUTUBE_MOVIES]) {
    if (!seen.has(item.videoId)) {
      seen.add(item.videoId);
      merged.push(item);
    }
  }

  const filtered = filterByQuery(merged).slice(0, params.limit);
  return {
    configured: true,
    source: rssItems.length > 0 ? 'youtube-rss' : 'curated',
    movies: filtered,
  };
}

export async function getYoutubeMovieById(videoId: string): Promise<YoutubeMovieItem | null> {
  const existing = CURATED_YOUTUBE_MOVIES.find((m) => m.videoId === videoId);
  if (existing) return existing;

  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const oembed = (await res.json()) as { title?: string; author_name?: string };
    return buildYoutubeMovieItem({
      videoId,
      title: stripHtml(oembed.title || 'Phim YouTube Full HD'),
      description: `Phát trực tiếp từ kênh chính chủ ${oembed.author_name || 'YouTube'} với chất lượng Full HD.`,
      channelTitle: oembed.author_name || 'YouTube Official',
      releaseYear: new Date().getFullYear(),
      durationLabel: 'Full HD',
      region: 'vn',
      qualityLabel: 'Full HD 1080p',
      tags: ['YouTube Official', 'Full HD'],
    });
  } catch {
    return null;
  }
}
