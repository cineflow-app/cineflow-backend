import type { FastifyInstance } from 'fastify';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middlewares/auth.js';

export async function watchlistRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  // GET /api/watchlist
  app.get('/', async (request, reply) => {
    const userId = request.authUser!.sub;
    const items = await prisma.watchlist.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        movie: {
          include: { genres: { include: { genre: true } } },
        },
      },
    });

    return reply.send({
      watchlist: items.map((i) => ({
        id: i.id,
        movieId: i.movieId,
        createdAt: i.createdAt,
        movie: {
          ...i.movie,
          genres: i.movie.genres.map((g) => g.genre),
        },
      })),
    });
  });

  // POST /api/watchlist/:movieId
  app.post<{ Params: { movieId: string } }>('/:movieId', async (request, reply) => {
    const userId = request.authUser!.sub;
    const { movieId } = request.params;

    const movie = await prisma.movie.findUnique({ where: { id: movieId }, select: { id: true } });
    if (!movie) {
      return reply.code(404).send({ error: 'NotFound', message: 'Phim không tồn tại.' });
    }

    const item = await prisma.watchlist.upsert({
      where: { userId_movieId: { userId, movieId } },
      update: {},
      create: { userId, movieId },
    });

    return reply.code(201).send({ item });
  });

  // DELETE /api/watchlist/:movieId
  app.delete<{ Params: { movieId: string } }>('/:movieId', async (request, reply) => {
    const userId = request.authUser!.sub;
    const { movieId } = request.params;

    await prisma.watchlist.deleteMany({
      where: { userId, movieId },
    });

    return reply.send({ ok: true });
  });
}
