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

// Toàn bộ streamUrl đã được xác thực HTTP 200 OK (HLS .m3u8 tốc độ cao)
// Toàn bộ posterUrl & backdropUrl lưu cục bộ trong /images/ để tải tức thì & không bị chặn hotlink
const MOVIES = [
  {
    slug: 'tears-of-steel',
    title: 'Tears of Steel',
    description:
      'Trong bối cảnh Amsterdam tương lai bị các robot hủy diệt chiếm đóng, một nhóm chiến binh và nhà khoa học cố gắng tái hiện một khoảnh khắc định mệnh trong quá khứ để cứu lấy nhân loại.',
    releaseYear: 2012,
    durationSeconds: 734,
    posterUrl: '/api/catalog/poster?title=Tears+of+Steel&year=2012',
    backdropUrl: '/api/catalog/poster?title=Tears+of+Steel&year=2012',
    streamUrl: 'https://test-streams.mux.dev/tos_ismc/main.m3u8',
    trailerUrl: 'https://www.youtube.com/watch?v=R6MlUcmOul8',
    rating: 8.4,
    featured: true,
    genres: ['vien-tuong', 'hanh-dong'],
  },
  {
    slug: 'sintel',
    title: 'Sintel',
    description:
      'Một cô gái trẻ tên Sintel bước vào hành trình đầy hiểm nguy băng qua những vùng đất hoang dã dưới bầu trời đêm để tìm lại chú rồng con mà cô từng cứu sống và gắn bó.',
    releaseYear: 2010,
    durationSeconds: 888,
    posterUrl: '/api/catalog/poster?title=Sintel&year=2010',
    backdropUrl: '/api/catalog/poster?title=Sintel&year=2010',
    streamUrl:
      'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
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
    posterUrl: '/api/catalog/poster?title=Big+Buck+Bunny&year=2008',
    backdropUrl: '/api/catalog/poster?title=Big+Buck+Bunny&year=2008',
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
    posterUrl: '/api/catalog/poster?title=Elephants+Dream&year=2006',
    backdropUrl: '/api/catalog/poster?title=Elephants+Dream&year=2006',
    streamUrl: 'https://test-streams.mux.dev/pts_shift/master.m3u8',
    trailerUrl: 'https://www.youtube.com/watch?v=TLkA0RELQ1g',
    rating: 7.7,
    featured: false,
    genres: ['hoat-hinh', 'vien-tuong', 'ky-ao'],
  },
];

async function main() {
  console.log('Seeding CineFlow database...');

  const genreMap = new Map<string, string>();
  for (const g of GENRES) {
    const genre = await prisma.genre.upsert({
      where: { slug: g.slug },
      update: { name: g.name },
      create: g,
    });
    genreMap.set(g.slug, genre.id);
  }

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
