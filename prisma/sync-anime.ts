import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  YOUTUBE_RSS_CHANNELS,
  parseYoutubeAtomFeed,
  slugifyTitle,
} from '../src/modules/catalog/catalog.service.js';

const prisma = new PrismaClient();

function cleanAnimeTitle(raw: string): string {
  return raw
    .replace(/【[^】]+】/g, '')
    .replace(/\[Việt sub\]/gi, '(Vietsub)')
    .replace(/-\s*Bản Vietsub/gi, '(Vietsub)')
    .replace(/-\s*Vietsub/gi, '(Vietsub)')
    .replace(/[《》⟪⟫]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
}

async function main() {
  const animeGenre = await prisma.genre.upsert({
    where: { slug: 'anime' },
    update: { name: 'Anime' },
    create: { slug: 'anime', name: 'Anime' },
  });
  const animGenre = await prisma.genre.upsert({
    where: { slug: 'hoat-hinh' },
    update: { name: 'Hoạt hình' },
    create: { slug: 'hoat-hinh', name: 'Hoạt hình' },
  });

  const animeChannels = YOUTUBE_RSS_CHANNELS.filter((c) => c.region === 'anime');
  let added = 0;

  for (const channel of animeChannels) {
    try {
      const res = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`,
        {
          signal: AbortSignal.timeout(8000),
          headers: { 'User-Agent': 'CineFlow/2.0' },
        },
      );
      if (!res.ok) continue;
      const xml = await res.text();
      const parsed = parseYoutubeAtomFeed(xml, channel);
      console.log(`Channel ${channel.name}: found ${parsed.length} full anime episodes`);

      for (const item of parsed) {
        const title = cleanAnimeTitle(item.title);
        const slug = slugifyTitle(title, `anime-${item.videoId}`);
        const existing = await prisma.movie.findFirst({
          where: { OR: [{ slug }, { streamUrl: item.watchUrl }] },
        });
        if (existing) continue;

        const hash = item.videoId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        const rating = Number((8.1 + (hash % 12) * 0.1).toFixed(1));

        await prisma.movie.create({
          data: {
            slug,
            title,
            description:
              item.description.length >= 20
                ? item.description
                : `Anime bản quyền phát sóng chính thức trên ${channel.name} — xem Full HD trực tiếp trên CineFlow.`,
            releaseYear: item.releaseYear,
            durationSeconds: 1440, // Standard 24-minute full anime episode
            posterUrl: item.posterUrl,
            backdropUrl: item.backdropUrl,
            streamUrl: item.watchUrl,
            rating,
            featured: false,
            isSeries: false,
            isPublished: true,
            genres: {
              create: [{ genreId: animeGenre.id }, { genreId: animGenre.id }],
            },
          },
        });
        added += 1;
      }
    } catch (err) {
      console.warn(`Skipped ${channel.name}:`, (err as Error).message);
    }
  }

  const total = await prisma.movie.count({ where: { isPublished: true } });
  const animeTotal = await prisma.movie.count({
    where: { isPublished: true, genres: { some: { genre: { slug: 'anime' } } } },
  });
  console.log(
    `DONE! Added ${added} official Anime Vietsub/HD episodes into Neon DB. Total Anime: ${animeTotal}, Total Published Movies: ${total}.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
