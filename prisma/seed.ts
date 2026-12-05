import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

const GENRES = [
  { name: 'Hoạt hình', slug: 'hoat-hinh' },
  { name: 'Viễn tưởng', slug: 'vien-tuong' },
  { name: 'Hành động', slug: 'hanh-dong' },
  { name: 'Phiêu lưu', slug: 'phieu-luu' },
  { name: 'Hài hước', slug: 'hai-huoc' },
  { name: 'Kỳ ảo', slug: 'ky-ao' },
];

const MOVIES = [
  {
    slug: 'tears-of-steel',
    title: 'Tears of Steel',
    description:
      'Trong bối cảnh Amsterdam tương lai bị các robot hủy diệt chiếm đóng, một nhóm chiến binh và nhà khoa học cố gắng tái hiện một khoảnh khắc định mệnh trong quá khứ để cứu lấy nhân loại.',
    releaseYear: 2012,
    durationSeconds: 734,
    posterUrl: 'https://mango.blender.org/wp-content/uploads/2012/09/tos_poster_low.jpg',
    backdropUrl: 'https://mango.blender.org/wp-content/uploads/2012/05/01_thom_celia_bridge.jpg',
    streamUrl:
      'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    trailerUrl: 'https://www.youtube.com/watch?v=R6MlUcmOul8',
    rating: 8.4,
    featured: true,
    genres: ['vien-tuong', 'hanh-dong'],
  },
  {
    slug: 'sintel',
    title: 'Sintel',
    description:
      'Một cô gái trẻ tên Sintel bước vào hành trình đầy hiểm nguy băng qua những vùng đất hoang dã để tìm lại chú rồng con mà cô từng cứu sống và gắn bó.',
    releaseYear: 2010,
    durationSeconds: 888,
    posterUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Sintel_poster.jpg/800px-Sintel_poster.jpg',
    backdropUrl: 'https://durian.blender.org/wp-content/uploads/2010/06/sintel_trailer_1080.jpg',
    streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
    trailerUrl: 'https://www.youtube.com/watch?v=ac7KhViaVqc',
    rating: 8.8,
    featured: true,
    genres: ['hoat-hinh', 'ky-ao', 'phieu-luu'],
  },
  {
    slug: 'big-buck-bunny',
    title: 'Big Buck Bunny',
    description:
      'Một chú thỏ khổng lồ hiền lành quyết định dạy cho ba loài gặm nhấm tinh nghịch một bài học nhớ đời sau khi chúng phá hoại những sinh vật nhỏ bé trong khu rừng yên bình.',
    releaseYear: 2008,
    durationSeconds: 596,
    posterUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Big_buck_bunny_poster_big.jpg/800px-Big_buck_bunny_poster_big.jpg',
    backdropUrl: 'https://peach.blender.org/wp-content/uploads/title_anouncement.jpg',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    trailerUrl: 'https://www.youtube.com/watch?v=YE7VzlLtp-4',
    rating: 8.1,
    featured: true,
    genres: ['hoat-hinh', 'hai-huoc', 'phieu-luu'],
  },
  {
    slug: 'elephants-dream',
    title: 'Elephants Dream',
    description:
      'Proog và Emo bước vào một thế giới siêu thực bên trong một cỗ máy khổng lồ vô tận, nơi thực tại và trí tưởng tượng đan xen đầy kịch tính.',
    releaseYear: 2006,
    durationSeconds: 653,
    posterUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e8/Elephants_Dream_s5_both.jpg/800px-Elephants_Dream_s5_both.jpg',
    backdropUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/Elephants_Dream_s5_proog.jpg/1280px-Elephants_Dream_s5_proog.jpg',
    streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    trailerUrl: 'https://www.youtube.com/watch?v=TLkA0RELQ1g',
    rating: 7.7,
    featured: false,
    genres: ['hoat-hinh', 'vien-tuong', 'ky-ao'],
  },
];

async function main() {
  console.log('Seeding CineFlow database...');

  // 1. Seed Genres
  const genreMap = new Map<string, string>();
  for (const g of GENRES) {
    const genre = await prisma.genre.upsert({
      where: { slug: g.slug },
      update: { name: g.name },
      create: g,
    });
    genreMap.set(g.slug, genre.id);
  }

  // 2. Seed Movies
  for (const m of MOVIES) {
    const { genres, ...movieData } = m;
    const movie = await prisma.movie.upsert({
      where: { slug: movieData.slug },
      update: movieData,
      create: movieData,
    });

    for (const genreSlug of genres) {
      const genreId = genreMap.get(genreSlug);
      if (genreId) {
        await prisma.movieGenre.upsert({
          where: { movieId_genreId: { movieId: movie.id, genreId } },
          update: {},
          create: { movieId: movie.id, genreId },
        });
      }
    }
  }

  // 3. Seed Demo Users (Admin & Standard User)
  const adminHash = await argon2.hash('Admin@123456', { type: argon2.argon2id });
  await prisma.user.upsert({
    where: { email: 'admin@cineflow.local' },
    update: {},
    create: {
      email: 'admin@cineflow.local',
      name: 'CineFlow Admin',
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  const demoHash = await argon2.hash('Demo@123456', { type: argon2.argon2id });
  await prisma.user.upsert({
    where: { email: 'demo@cineflow.local' },
    update: {},
    create: {
      email: 'demo@cineflow.local',
      name: 'Demo User',
      passwordHash: demoHash,
      role: Role.USER,
    },
  });

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
