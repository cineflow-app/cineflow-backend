import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { buildMovieSearchText } from '../src/utils/text.js';

const prisma = new PrismaClient();

async function main() {
  const movies = await prisma.movie.findMany({
    include: { genres: { include: { genre: { select: { name: true } } } } },
  });

  console.log(`Backfilling searchText for ${movies.length} movies...`);
  let updated = 0;

  for (const m of movies) {
    const searchText = buildMovieSearchText(
      m.title,
      m.description,
      m.genres.map((g) => g.genre.name),
    );
    if (m.searchText !== searchText) {
      await prisma.movie.update({
        where: { id: m.id },
        data: { searchText },
      });
      updated++;
    }
  }

  console.log(`Done! Updated searchText on ${updated}/${movies.length} movies.`);
}

main()
  .catch((err) => {
    console.error('Backfill failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
