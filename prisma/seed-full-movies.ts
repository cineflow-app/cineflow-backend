import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface FullMovieSeed {
  slug: string;
  title: string;
  description: string;
  releaseYear: number;
  durationSeconds: number;
  videoId: string;
  rating: number;
  featured: boolean;
  isSeries?: boolean;
  genreSlugs: { slug: string; name: string }[];
  episodes?: {
    seasonNumber: number;
    episodeNumber: number;
    title: string;
    description: string;
    durationSeconds: number;
    videoId: string;
  }[];
}

const FULL_MOVIES: FullMovieSeed[] = [
  // Phim Việt Nam Trọn Bộ (Full Episodes & Series)
  {
    slug: 'bo-gia-web-drama-full',
    title: 'Bố Già (Bản Chính Chủ Full HD)',
    description:
      'Câu chuyện gia đình bình dị nhưng đầy cảm xúc về ông Ba Sang — người cha hết lòng vì con cái giữa xóm lao động Sài Gòn. Quy tụ Trấn Thành, Lê Giang, Tuấn Trần, Uyển Ân.',
    releaseYear: 2020,
    durationSeconds: 2880,
    videoId: 'Lz8nvVp3MNE',
    rating: 9.1,
    featured: true,
    genreSlugs: [
      { slug: 'phim-viet-nam', name: 'Phim Việt Nam' },
      { slug: 'hai-huoc', name: 'Hài hước' },
    ],
  },
  {
    slug: 'hem-cut-tron-bo-full',
    title: 'Hẻm Cụt (Phim Bộ Việt Nam Full HD)',
    description:
      'Phim bộ hài Tết đầy duyên dáng về xóm hẻm nhỏ Sài Gòn ngày cận Tết với Trấn Thành, Lê Giang, Dương Lâm, Quốc Khánh, NSND Ngọc Giàu.',
    releaseYear: 2022,
    durationSeconds: 2640,
    videoId: 'JHLMP_iQWGo',
    rating: 8.9,
    featured: true,
    isSeries: true,
    genreSlugs: [
      { slug: 'phim-viet-nam', name: 'Phim Việt Nam' },
      { slug: 'hai-huoc', name: 'Hài hước' },
    ],
    episodes: [
      {
        seasonNumber: 1,
        episodeNumber: 1,
        title: 'Tiếng Lành Đồn Xa',
        description: 'Mở màn câu chuyện dở khóc dở cười của xóm hẻm nhỏ Sài Gòn ngày giáp Tết.',
        durationSeconds: 2640,
        videoId: 'JHLMP_iQWGo',
      },
      {
        seasonNumber: 1,
        episodeNumber: 2,
        title: 'Người Văn Minh',
        description: 'Những hiểu lầm liên tiếp đẩy cao trào hài hước lẫn sâu lắng của xóm hẻm.',
        durationSeconds: 2520,
        videoId: 'xPrIFCTHicw',
      },
      {
        seasonNumber: 1,
        episodeNumber: 3,
        title: 'Gia Đình, Gia Đình',
        description: 'Những góc khuất tình thân dần được hé mở giữa tiếng cười và nước mắt.',
        durationSeconds: 2760,
        videoId: 'vLfB38iI2lA',
      },
    ],
  },
  {
    slug: 'chu-tich-giao-hang-full',
    title: 'Chủ Tịch Giao Hàng (Full HD)',
    description:
      'Hành trình bất ngờ của chàng shipper nghèo bỗng trở thành chủ tịch một tập đoàn lớn, quy tụ Trường Giang, Tiểu Vy, Đại Nghĩa, Hồng Đào.',
    releaseYear: 2022,
    durationSeconds: 2700,
    videoId: '7_yp7PhN-HM',
    rating: 8.6,
    featured: false,
    genreSlugs: [
      { slug: 'phim-viet-nam', name: 'Phim Việt Nam' },
      { slug: 'hai-huoc', name: 'Hài hước' },
    ],
  },

  // Phim Lẻ Quốc Tế Mới Trọn Bộ (85 - 105 phút Full HD)
  {
    slug: '100-degrees-below-zero-full',
    title: '100 Degrees Below Zero (Trọn Bộ)',
    description:
      'Thảm họa băng hà bất ngờ ập xuống châu Âu chỉ trong 24 giờ khi hàng loạt núi lửa phun trào che kín bầu trời. Một gia đình phải chạy đua sinh tử giữa cái lạnh âm 100 độ.',
    releaseYear: 2026,
    durationSeconds: 5340,
    videoId: 'iD-oyqbKW4k',
    rating: 8.2,
    featured: true,
    genreSlugs: [
      { slug: 'vien-tuong', name: 'Viễn tưởng' },
      { slug: 'hanh-dong', name: 'Hành động' },
    ],
  },
  {
    slug: 'rendel-dark-vengeance-full',
    title: 'Rendel: Dark Vengeance (Trọn Bộ)',
    description:
      'Siêu anh hùng bóng đêm Rendel đơn độc đối đầu tổ chức tội phạm VALA trong màn báo thù hành động mãn nhãn trọn bộ 105 phút.',
    releaseYear: 2024,
    durationSeconds: 6300,
    videoId: 'ra0vF8YSvps',
    rating: 8.4,
    featured: true,
    genreSlugs: [{ slug: 'hanh-dong', name: 'Hành động' }],
  },
  {
    slug: 'vanished-without-a-trace-full',
    title: 'Vanished Without a Trace (Trọn Bộ)',
    description:
      'Dựa trên vụ án có thật gây chấn động: 26 học sinh cùng tài xế xe buýt mất tích bí ẩn giữa ban ngày, mở ra cuộc truy tìm nghẹt thở từng phút.',
    releaseYear: 2026,
    durationSeconds: 5520,
    videoId: 'gMfaCQFhSMY',
    rating: 8.1,
    featured: false,
    genreSlugs: [{ slug: 'hanh-dong', name: 'Hành động' }],
  },
  {
    slug: 'a-birders-guide-to-everything-full',
    title: "A Birder's Guide to Everything (Trọn Bộ)",
    description:
      'Chuyến phiêu lưu hài hước và ấm áp của nhóm bạn trẻ đi tìm loài chim huyền thoại cùng sự góp mặt của nam tài tử đoạt giải Oscar Ben Kingsley.',
    releaseYear: 2024,
    durationSeconds: 5160,
    videoId: 'bopJV_Xk_Ls',
    rating: 8.3,
    featured: false,
    genreSlugs: [
      { slug: 'hai-huoc', name: 'Hài hước' },
      { slug: 'phieu-luu', name: 'Phiêu lưu' },
    ],
  },
  {
    slug: 'fever-mystery-thriller-full',
    title: 'Fever — Cơn Sốt Bí Ẩn (Trọn Bộ)',
    description:
      'Bức tranh tâm lý giật gân đầy bí ẩn với sự tham gia của Teri Hatcher và Henry Thomas xoay quanh những bí mật đen tối trong một khu chung cư cũ.',
    releaseYear: 2024,
    durationSeconds: 5700,
    videoId: 'NG4UEfI2qes',
    rating: 7.9,
    featured: false,
    genreSlugs: [{ slug: 'kinh-di', name: 'Kinh dị' }],
  },
  {
    slug: 'saturn-3-sci-fi-full',
    title: 'Saturn 3 — Trạm Không Gian Sao Thổ (Trọn Bộ)',
    description:
      'Tác phẩm khoa học viễn tưởng kinh điển với Kirk Douglas và Farrah Fawcett: hai nhà khoa học trên vệ tinh Sao Thổ phải chiến đấu sinh tồn trước robot sát thủ mất kiểm soát.',
    releaseYear: 2024,
    durationSeconds: 5280,
    videoId: 'wgBnLO4Pnb0',
    rating: 8.0,
    featured: false,
    genreSlugs: [{ slug: 'vien-tuong', name: 'Viễn tưởng' }],
  },
  {
    slug: 'false-profits-full',
    title: 'False Profits (Trọn Bộ)',
    description:
      'Bộ phim chính kịch kịch tính phơi bày những góc khuất tài chính và tham vọng đằng sau ánh hào quang sân khấu.',
    releaseYear: 2026,
    durationSeconds: 5460,
    videoId: 'ux_qLt4mpZs',
    rating: 7.8,
    featured: false,
    genreSlugs: [{ slug: 'kinh-dien', name: 'Kinh điển' }],
  },
  {
    slug: 'through-sickness-and-hell-full',
    title: 'Through Sickness and Hell (Trọn Bộ)',
    description:
      'Câu chuyện giật gân đầy căng thẳng về một nữ cảnh sát phải tìm cách thoát khỏi vòng vây nguy hiểm ngay trong chính ngôi nhà của mình.',
    releaseYear: 2026,
    durationSeconds: 5400,
    videoId: 'Cyb1Bdvll4A',
    rating: 7.9,
    featured: false,
    genreSlugs: [{ slug: 'hanh-dong', name: 'Hành động' }],
  },
];

async function main() {
  let added = 0;
  for (const item of FULL_MOVIES) {
    const genreIds: string[] = [];
    for (const g of item.genreSlugs) {
      const genre = await prisma.genre.upsert({
        where: { slug: g.slug },
        update: { name: g.name },
        create: g,
      });
      genreIds.push(genre.id);
    }

    const posterUrl = `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
    const backdropUrl = `https://i.ytimg.com/vi/${item.videoId}/maxresdefault.jpg`;
    const streamUrl = `https://www.youtube.com/watch?v=${item.videoId}`;

    const movie = await prisma.movie.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        description: item.description,
        releaseYear: item.releaseYear,
        durationSeconds: item.durationSeconds,
        posterUrl,
        backdropUrl,
        streamUrl,
        rating: item.rating,
        featured: item.featured,
        isSeries: Boolean(item.isSeries),
        isPublished: true,
      },
      create: {
        slug: item.slug,
        title: item.title,
        description: item.description,
        releaseYear: item.releaseYear,
        durationSeconds: item.durationSeconds,
        posterUrl,
        backdropUrl,
        streamUrl,
        rating: item.rating,
        featured: item.featured,
        isSeries: Boolean(item.isSeries),
        isPublished: true,
        genres: {
          create: genreIds.map((genreId) => ({ genreId })),
        },
      },
    });

    if (item.episodes && item.episodes.length > 0) {
      for (const ep of item.episodes) {
        await prisma.episode.upsert({
          where: {
            movieId_seasonNumber_episodeNumber: {
              movieId: movie.id,
              seasonNumber: ep.seasonNumber,
              episodeNumber: ep.episodeNumber,
            },
          },
          update: {
            title: ep.title,
            description: ep.description,
            durationSeconds: ep.durationSeconds,
            streamUrl: `https://www.youtube.com/watch?v=${ep.videoId}`,
            thumbnailUrl: `https://i.ytimg.com/vi/${ep.videoId}/hqdefault.jpg`,
          },
          create: {
            movieId: movie.id,
            seasonNumber: ep.seasonNumber,
            episodeNumber: ep.episodeNumber,
            title: ep.title,
            description: ep.description,
            durationSeconds: ep.durationSeconds,
            streamUrl: `https://www.youtube.com/watch?v=${ep.videoId}`,
            thumbnailUrl: `https://i.ytimg.com/vi/${ep.videoId}/hqdefault.jpg`,
          },
        });
      }
    }

    added += 1;
  }

  const total = await prisma.movie.count({ where: { isPublished: true } });
  console.log(`Seeded/updated ${added} full-length movies into Neon DB (total published: ${total}).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
