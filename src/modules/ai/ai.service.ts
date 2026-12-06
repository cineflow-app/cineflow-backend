import { env } from '../../config/env.js';

export interface AiCatalogMovie {
  id: string;
  slug: string;
  title: string;
  description: string;
  releaseYear: number;
  durationSeconds: number;
  posterUrl: string;
  rating: number;
  isSeries?: boolean;
  genres: { slug: string; name: string }[];
}

export interface AiMovieRecommendation {
  id: string;
  slug: string;
  title: string;
  releaseYear: number;
  rating: number;
  posterUrl: string;
  genres: string[];
  reason: string;
}

const INTENT_GENRE_RULES: Array<{ pattern: RegExp; genreSlugs: string[]; label: string }> = [
  { pattern: /\b(anime|hoạt hình|vietsub|nhật|manga|isekai)\b/i, genreSlugs: ['anime', 'hoat-hinh'], label: 'Anime Vietsub' },
  { pattern: /\b(việt nam|phim việt|trấn thành|trường giang|bố già|hẻm cụt)\b/i, genreSlugs: ['phim-viet-nam'], label: 'Phim Việt Nam' },
  { pattern: /\b(hành động|action|đánh nhau|siêu anh hùng|bắn súng|hình sự)\b/i, genreSlugs: ['hanh-dong'], label: 'Hành động' },
  { pattern: /\b(kinh dị|ma|horror|rùng rợn|giật gân|bí ẩn)\b/i, genreSlugs: ['kinh-di'], label: 'Kinh dị' },
  { pattern: /\b(hài|vui|cười|comedy|gia đình|nhẹ nhàng)\b/i, genreSlugs: ['hai-huoc'], label: 'Hài hước' },
  { pattern: /\b(viễn tưởng|sci-?fi|vũ trụ|tương lai|robot|thảm họa)\b/i, genreSlugs: ['vien-tuong'], label: 'Viễn tưởng' },
  { pattern: /\b(phiêu lưu|adventure|khám phá|du hành)\b/i, genreSlugs: ['phieu-luu'], label: 'Phiêu lưu' },
  { pattern: /\b(tài liệu|documentary|lịch sử)\b/i, genreSlugs: ['tai-lieu'], label: 'Tài liệu' },
];

export function rankMoviesForPrompt(
  prompt: string,
  catalog: AiCatalogMovie[],
  limit = 4,
): { matchedLabel: string | null; recommendations: AiMovieRecommendation[] } {
  const cleanPrompt = prompt.trim().toLowerCase();
  const matchedIntents = INTENT_GENRE_RULES.filter((r) => r.pattern.test(cleanPrompt));
  const wantNewest = /\b(mới|2026|2025|gần đây|hiện hành|new)\b/i.test(cleanPrompt);
  const wantTopRated = /\b(hay nhất|điểm cao|top|xuất sắc|best|rate)\b/i.test(cleanPrompt);
  const wantSeries = /\b(phim bộ|nhiều tập|series)\b/i.test(cleanPrompt);

  const tokens = cleanPrompt
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored = catalog.map((movie) => {
    let score = movie.rating * 1.5;
    const movieGenreSlugs = movie.genres.map((g) => g.slug);
    const haystack = `${movie.title} ${movie.description} ${movie.genres.map((g) => g.name).join(' ')}`.toLowerCase();

    for (const intent of matchedIntents) {
      if (intent.genreSlugs.some((slug) => movieGenreSlugs.includes(slug))) {
        score += 35;
      }
    }

    for (const token of tokens) {
      if (movie.title.toLowerCase().includes(token)) score += 18;
      else if (haystack.includes(token)) score += 6;
    }

    if (wantNewest) score += (movie.releaseYear - 2018) * 3;
    if (wantTopRated) score += movie.rating * 3;
    if (wantSeries && movie.isSeries) score += 25;

    return { movie, score };
  });

  const top = scored
    .sort((a, b) => b.score - a.score || b.movie.releaseYear - a.movie.releaseYear)
    .slice(0, limit);

  const matchedLabel = matchedIntents[0]?.label || null;

  const recommendations: AiMovieRecommendation[] = top.map(({ movie }) => ({
    id: movie.id,
    slug: movie.slug,
    title: movie.title,
    releaseYear: movie.releaseYear,
    rating: movie.rating,
    posterUrl: movie.posterUrl,
    genres: movie.genres.map((g) => g.name),
    reason: `${movie.genres[0]?.name || 'Phim Full HD'} • ${movie.releaseYear} • ${movie.rating.toFixed(1)}★`,
  }));

  return { matchedLabel, recommendations };
}

export async function generateAiReply(params: {
  prompt: string;
  matchedLabel: string | null;
  recommendations: AiMovieRecommendation[];
}): Promise<{ reply: string; provider: 'gemini' | 'cineflow-rag' }> {
  const { prompt, matchedLabel, recommendations } = params;

  if (env.GEMINI_API_KEY && env.GEMINI_API_KEY.length >= 16 && recommendations.length > 0) {
    try {
      const movieContext = recommendations
        .map((m, i) => `${i + 1}. "${m.title}" (${m.releaseYear}, ${m.rating}★, thể loại: ${m.genres.join(', ')})`)
        .join('\n');

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(7000),
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Bạn là trợ lý điện ảnh CineFlow AI thân thiện, trả lời ngắn gọn (2-3 câu tiếng Việt) dựa trên danh sách phim CÓ THẬT đang phát Full HD sau đây:\n${movieContext}\n\nYêu cầu của người xem: "${prompt}"\nHãy gợi ý ngắn gọn, tự nhiên và chỉ nhắc tên các phim có trong danh sách trên.`,
                  },
                ],
              },
            ],
          }),
        },
      );

      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return { reply: text, provider: 'gemini' };
        }
      }
    } catch {
      // Fall through cleanly to local RAG response
    }
  }

  if (recommendations.length === 0) {
    return {
      reply:
        'Hiện mình chưa tìm thấy phim khớp chính xác yêu cầu này trong kho. Bạn thử hỏi theo thể loại như "Anime Vietsub", "Phim Việt Nam", "Hành động 2026" hoặc "Kinh dị" nhé!',
      provider: 'cineflow-rag',
    };
  }

  const lead = matchedLabel
    ? `Mình đã lọc ra ${recommendations.length} tựa **${matchedLabel}** trọn bộ Full HD hợp gu bạn nhất:`
    : `Đây là ${recommendations.length} bộ phim trọn bộ Full HD đang có sẵn trên CineFlow phù hợp nhất với yêu cầu của bạn:`;

  return {
    reply: `${lead} Bấm trực tiếp vào bất kỳ thẻ phim nào bên dưới để xem ngay không cần chờ!`,
    provider: 'cineflow-rag',
  };
}
