import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { pool } from './database';
import type { Actor } from './chess-service';
import { legalMoves, other, play, startHand, type Hand, type Seat } from './poker-engine';

type Room = {
  players: [Actor, Actor?];
  hand?: Hand;
  version: number;
  hands?: number;
  endedBy?: Seat;
};
const roomCode = z.string().regex(/^[a-f0-9]{24}$/u);
const moveInput = z
  .object({ version: z.number().int(), move: z.enum(['fold', 'check', 'call', 'raise', 'next']) })
  .strict();

export function registerPoker(
  app: FastifyInstance,
  actorFrom: (cookies: Record<string, string | undefined>) => Promise<Actor | null>,
) {
  async function lookup(code: string, client?: PoolClient) {
    const connection = client ?? pool;
    return (
      await connection.query<{ room: Room }>(
        'SELECT room FROM poker_rooms WHERE code=$1' + (client ? ' FOR UPDATE' : ''),
        [code],
      )
    ).rows[0]?.room;
  }
  async function save(client: PoolClient, code: string, room: Room) {
    await client.query(
      'UPDATE poker_rooms SET room=$2, guest_identity=$3, updated_at=now() WHERE code=$1',
      [code, JSON.stringify(room), room.players[1]?.identity ?? null],
    );
  }
  async function withRoom<T>(action: (client: PoolClient) => Promise<T>) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  const seatOf = (room: Room, player: Actor) =>
    room.players.findIndex((seat) => seat?.identity === player.identity);
  function view(room: Room, seat: Seat) {
    const hand = room.hand;
    return {
      version: room.version,
      endedBy: room.endedBy,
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
            moves: room.endedBy === undefined ? legalMoves(hand, seat) : [],
            next:
              room.endedBy === undefined &&
              hand.winner !== undefined &&
              hand.stacks.every((stack) => stack > 0),
          }
        : null,
    };
  }
  const limited = { config: { rateLimit: { max: 12, timeWindow: '1 minute' } } };
  app.get('/api/poker/resume', async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const { rows } = await pool.query<{ code: string }>(
      `SELECT code FROM poker_rooms
       WHERE (host_identity=$1 OR guest_identity=$1)
       AND NOT (room ? 'endedBy')
       AND (guest_identity IS NULL OR NOT (room->'hand' ? 'winner') OR
         ((room->'hand'->'stacks'->>0)::int > 0 AND (room->'hand'->'stacks'->>1)::int > 0))
       ORDER BY updated_at DESC LIMIT 1`,
      [actor.identity],
    );
    return { code: rows[0]?.code ?? null };
  });
  app.post('/api/poker/rooms', limited, async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    await pool.query(
      "DELETE FROM poker_rooms WHERE code IN (SELECT code FROM poker_rooms WHERE updated_at < now() - interval '90 days' LIMIT 40)",
    );
    const code = randomBytes(12).toString('hex');
    await pool.query('INSERT INTO poker_rooms(code,room,host_identity) VALUES($1,$2,$3)', [
      code,
      JSON.stringify({ players: [actor], version: 0, hands: 0 }),
      actor.identity,
    ]);
    return { code };
  });
  app.post<{ Params: { code: string } }>(
    '/api/poker/rooms/:code/join',
    limited,
    async (request, reply) => {
      const actor = await actorFrom(request.cookies);
      if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
      const code = roomCode.parse(request.params.code);
      return withRoom(async (client) => {
        const room = await lookup(code, client);
        if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
        const seat = seatOf(room, actor);
        if (seat !== -1) return view(room, seat as Seat);
        if (room.endedBy !== undefined) return reply.code(410).send({ error: 'NOT_FOUND' });
        if (room.players[1]) return reply.code(409).send({ error: 'ROOM_FULL' });
        room.players[1] = actor;
        room.hand = startHand(0, [500, 500]);
        room.version++;
        await save(client, code, room);
        return view(room, 1);
      });
    },
  );
  app.get<{ Params: { code: string } }>('/api/poker/rooms/:code', async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const room = await lookup(roomCode.parse(request.params.code));
    if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
    const seat = seatOf(room, actor);
    if (seat === -1) return reply.code(403).send({ error: 'FORBIDDEN' });
    return view(room, seat as Seat);
  });
  app.post<{ Params: { code: string } }>('/api/poker/rooms/:code/move', async (request, reply) => {
    const actor = await actorFrom(request.cookies);
    if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
    const code = roomCode.parse(request.params.code);
    const input = moveInput.parse(request.body);
    return withRoom(async (client) => {
      const room = await lookup(code, client);
      if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
      const seat = seatOf(room, actor);
      if (seat === -1) return reply.code(403).send({ error: 'FORBIDDEN' });
      if (room.endedBy !== undefined) return reply.code(409).send({ error: 'TABLE_ENDED' });
      const hand = room.hand;
      if (!hand || input.version !== room.version)
        return reply.code(409).send({ error: 'STALE_VERSION' });
      if (input.move === 'next') {
        if (hand.winner === undefined || hand.stacks.includes(0))
          return reply.code(409).send({ error: 'INVALID_REQUEST' });
        room.hand = startHand(other(hand.dealer), hand.stacks);
      } else {
        if (!play(hand, seat as Seat, input.move))
          return reply.code(409).send({ error: 'INVALID_REQUEST' });
        if (hand.winner !== undefined) room.hands = (room.hands ?? 0) + 1;
      }
      room.version++;
      await save(client, code, room);
      return view(room, seat as Seat);
    });
  });
  app.post<{ Params: { code: string } }>(
    '/api/poker/rooms/:code/resign',
    limited,
    async (request, reply) => {
      const actor = await actorFrom(request.cookies);
      if (!actor) return reply.code(401).send({ error: 'UNAUTHORIZED' });
      const code = roomCode.parse(request.params.code);
      return withRoom(async (client) => {
        const room = await lookup(code, client);
        if (!room) return reply.code(404).send({ error: 'NOT_FOUND' });
        const seat = seatOf(room, actor);
        if (seat === -1) return reply.code(403).send({ error: 'FORBIDDEN' });
        if (room.endedBy === undefined && !room.hand?.stacks.includes(0)) {
          room.endedBy = seat as Seat;
          if (room.hand) {
            const hand = room.hand;
            const winner = other(seat as Seat);
            const chips = hand.stacks[0] + hand.stacks[1] + hand.pot + hand.bets[0] + hand.bets[1];
            if (hand.winner === undefined) room.hands = (room.hands ?? 0) + 1;
            hand.stacks = winner === 0 ? [chips, 0] : [0, chips];
            hand.winner = winner;
            hand.pot = 0;
            hand.bets = [0, 0];
          }
          room.version++;
          await save(client, code, room);
        }
        return view(room, seat as Seat);
      });
    },
  );
}
