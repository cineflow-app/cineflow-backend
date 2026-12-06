import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Hide ALL old movies (< 2018) and short films (< 30 minutes) from public catalog
  const hidden = await prisma.movie.updateMany({
    where: {
      OR: [{ releaseYear: { lt: 2018 } }, { durationSeconds: { lt: 1800 } }],
    },
    data: {
      isPublished: false,
      featured: false,
    },
  });

  // 2. Ensure ALL modern full-length movies (>= 2018 and >= 30 min) are published
  const published = await prisma.movie.updateMany({
    where: {
      releaseYear: { gte: 2018 },
      durationSeconds: { gte: 1800 },
    },
    data: {
      isPublished: true,
    },
  });

  // 3. Pick top 6 newest/highest-rated modern full-length movies for Hero Billboard
  await prisma.movie.updateMany({
    where: { isPublished: true },
    data: { featured: false },
  });

  const topModern = await prisma.movie.findMany({
    where: { isPublished: true },
    orderBy: [{ releaseYear: 'desc' }, { rating: 'desc' }],
    take: 6,
    select: { id: true, title: true, releaseYear: true },
  });

  if (topModern.length > 0) {
    await prisma.movie.updateMany({
      where: { id: { in: topModern.map((m) => m.id) } },
      data: { featured: true },
    });
  }

  const remaining = await prisma.movie.count({ where: { isPublished: true } });
  console.log(
    `Hidden ${hidden.count} old/short films. Kept ${remaining} modern full-length movies (updated ${published.count}).`,
  );
  console.log(
    'Hero Billboard:',
    topModern.map((m) => `${m.title} (${m.releaseYear})`).join(' | '),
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
