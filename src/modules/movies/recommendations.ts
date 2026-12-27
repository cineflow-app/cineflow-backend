export interface RecommendationCandidate {
  id: string;
  rating: number;
  viewCount?: number;
  featured: boolean;
  genres: { slug: string; name: string }[];
}

export interface UserTasteSignals {
  watchedMovieIds: Set<string>;
  genreWeights: Map<string, { name: string; weight: number }>;
}

export function buildTasteSignals(input: {
  history: Array<{ movieId: string; completed: boolean; genres: { slug: string; name: string }[] }>;
  watchlist: Array<{ movieId: string; genres: { slug: string; name: string }[] }>;
  reviews: Array<{ movieId: string; rating: number; genres: { slug: string; name: string }[] }>;
}): UserTasteSignals {
  const watchedMovieIds = new Set<string>();
  const genreWeights = new Map<string, { name: string; weight: number }>();

  const addWeight = (slug: string, name: string, delta: number) => {
    const current = genreWeights.get(slug);
    if (current) {
      current.weight += delta;
    } else {
      genreWeights.set(slug, { name, weight: delta });
    }
  };

  for (const h of input.history) {
    watchedMovieIds.add(h.movieId);
    const weight = h.completed ? 4 : 3;
    for (const g of h.genres) {
      addWeight(g.slug, g.name, weight);
    }
  }

  for (const w of input.watchlist) {
    for (const g of w.genres) {
      addWeight(g.slug, g.name, 3);
    }
  }

  for (const r of input.reviews) {
    if (r.rating >= 4) {
      for (const g of r.genres) {
        addWeight(g.slug, g.name, 5);
      }
    }
  }

  return { watchedMovieIds, genreWeights };
}

export function scorePersonalizedMovies<T extends RecommendationCandidate>(
  candidates: T[],
  signals: UserTasteSignals,
  limit = 10,
): { movies: T[]; topGenres: string[]; personalized: boolean } {
  const sortedGenres = Array.from(signals.genreWeights.values())
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);

  const personalized = sortedGenres.length > 0;
  const maxGenreWeight = sortedGenres[0]?.weight || 1;

  const unseen = candidates.filter((c) => !signals.watchedMovieIds.has(c.id));
  const pool = unseen.length >= Math.min(limit, 4) ? unseen : candidates;

  const ranked = pool
    .map((movie) => {
      let affinity = 0;
      for (const g of movie.genres) {
        const entry = signals.genreWeights.get(g.slug);
        if (entry) {
          affinity += entry.weight / maxGenreWeight;
        }
      }
      const qualityScore = movie.rating * 1.4 + Math.log1p(Math.max(0, movie.viewCount ?? 0)) * 1.2;
      const score = affinity * 6 + qualityScore + (movie.featured ? 1 : 0);
      return { movie, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.movie);

  return {
    movies: ranked,
    topGenres: sortedGenres.map((g) => g.name),
    personalized,
  };
}
