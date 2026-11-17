import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Actor } from './chess-service';
import { legalMoves, other, play, startHand, type Hand, type Seat } from './poker-engine';

type Room = { players: [Actor, Actor?]; hand?: Hand; version: number; touched: number };
const roomCode = z.string().regex(/^[a-f0-9]{24}$/u);
const moveInput = z
  .object({ version: z.number().int(), move: z.enum(['fold', 'check', 'call', 'raise', 'next']) })
  .strict();

export function registerPoker(
  app: FastifyInstance,
  actorFrom: (cookies: Record<string, string | undefined>) => Promise<Actor | null>,
) {
  const rooms = new Map<string, Room>();
  const idle = 60 * 60 * 1000;
  function lookup(code: string) {
    const room = rooms.get(code);
    if (room && Date.now() - room.touched < idle) return room;
    rooms.delete(code);
  }
  const seatOf = (room: Room, player: Actor) =>
    room.players.findIndex((seat) => seat?.identity === player.identity);
  function view(room: Room, seat: Seat) {
    const hand = room.hand;
    return {
      version: room.version,
      seat,
      players: room.players.map((player) => player?.name ?? null),
      hand: hand
        ? {
            stacks: hand.stacks,
            board: hand.board,
            street: hand.street,
            dealer: hand.dealer,
            turn: hand.turn,
            cards: hand.cards[seat],
            opponent: hand.showdown ? hand.cards[other(seat)] : null,
            bets: hand.bets,
            pot: hand.pot,
            winner: hand.winner,
            moves: legalMoves(hand, seat),
            next: hand.winner !== undefined && hand.stacks.every((stack) => stack > 0),
          }
        : null,
    };
  }
  const limited = { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } };
  app.post('/api/poker/rooms', limited, async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    for (const code of rooms.keys()) lookup(code);
    if (rooms.size >= 80) return reply.code(503).send({ error: 'SERVICE_UNAVAILABLE' });
    const code = randomBytes(12).toString('hex');
    rooms.set(code, { players: [actor], version: 0, touched: Date.now() });
    return { code };
  });
  app.post<{ Params: { code: string } }>(
    '/api/poker/rooms/:code/join',
    limited,
    async (request, reply) => {
      const actor = await actorFrom(request.cookies);
      if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
      const room = lookup(roomCode.parse(request.params.code));
      if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
      const seat = seatOf(room, actor);
      if (seat !== -1) return view(room, seat as Seat);
      if (room.players[1]) return reply.code(409).send({ error: 'ROOM_FULL' });
      room.players[1] = actor;
      room.hand = startHand(0, [500, 500]);
      room.version++;
      room.touched = Date.now();
      return view(room, 1);
    },
  );
  app.get<{ Params: { code: string } }>('/api/poker/rooms/:code', async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const room = lookup(roomCode.parse(request.params.code));
    if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
    const seat = seatOf(room, actor);
    if (seat === -1) return reply.code(403).send({ error: 'FORBIDDEN' });
    return view(room, seat as Seat);
  });
  app.post<{ Params: { code: string } }>('/api/poker/rooms/:code/move', async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const room = lookup(roomCode.parse(request.params.code));
    if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
    const seat = seatOf(room, actor);
    if (seat === -1) return reply.code(403).send({ error: 'FORBIDDEN' });
    const input = moveInput.parse(request.body);
    const hand = room.hand;
    if (!hand || input.version !== room.version)
      return reply.code(409).send({ error: 'STALE_VERSION' });
    if (input.move === 'next') {
      if (hand.winner === undefined || hand.stacks.includes(0))
        return reply.code(409).send({ error: 'INVALID_REQUEST' });
      room.hand = startHand(other(hand.dealer), hand.stacks);
    } else if (!play(hand, seat as Seat, input.move))
      return reply.code(409).send({ error: 'INVALID_REQUEST' });
    room.version++;
    room.touched = Date.now();
    return view(room, seat as Seat);
  });
}
