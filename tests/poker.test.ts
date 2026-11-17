import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { describe, expect, it } from 'vitest';
import { bestHand, legalMoves, play, startHand } from '../apps/server/src/poker-engine';
import { registerPoker } from '../apps/server/src/poker-service';

describe('heads-up Hold’em', () => {
  it('ranks a wheel straight below a six-high straight and handles flush kickers', () => {
    const wheel = [12, 13, 27, 41, 3, 7, 20];
    const six = [4, 13, 27, 41, 3, 7, 20];
    expect(bestHand(wheel)).toBeLessThan(bestHand(six));
    expect(bestHand([12, 10, 8, 5, 2, 13, 26])).toBeGreaterThan(
      bestHand([11, 10, 8, 5, 2, 13, 26]),
    );
  });

  it('posts the dealer on the small blind, rotates action and reveals a full all-in board', () => {
    const hand = startHand(0, [15, 500]);
    expect(hand.bets).toEqual([5, 10]);
    expect(legalMoves(hand, 1)).toEqual([]);
    expect(play(hand, 0, 'raise')).toBe(true);
    expect(play(hand, 1, 'call')).toBe(true);
    expect(hand.board).toHaveLength(5);
    expect(hand.showdown).toBe(true);
    expect(new Set([...hand.board, ...hand.cards.flat()]).size).toBe(9);
    expect(hand.stacks[0] + hand.stacks[1]).toBe(515);
    expect(legalMoves(hand, 0)).toEqual([]);
  });

  it('restricts room state to seats, never exposes the deck, and rejects stale moves', async () => {
    const app = Fastify();
    try {
      await app.register(fastifyCookie);
      registerPoker(app, async (cookies) =>
        cookies.player ? { identity: cookies.player, name: cookies.player, userId: null } : null,
      );
      const headers = (player: string) => ({ cookie: 'player=' + player });
      const create = await app.inject({
        method: 'POST',
        url: '/api/poker/rooms',
        headers: headers('host'),
      });
      expect(create.statusCode).toBe(200);
      const url = '/api/poker/rooms/' + create.json().code;
      const join = await app.inject({
        method: 'POST',
        url: url + '/join',
        headers: headers('friend'),
      });
      expect(join.statusCode).toBe(200);
      const first = (await app.inject({ url, headers: headers('host') })).json();
      expect(first.hand.cards).toHaveLength(2);
      expect(first.hand.cards.some((card: number) => join.json().hand.cards.includes(card))).toBe(
        false,
      );
      expect(first.hand.opponent).toBeNull();
      expect(first.hand).not.toHaveProperty('deck');
      expect((await app.inject({ url, headers: headers('stranger') })).statusCode).toBe(403);
      expect(
        (
          await app.inject({
            method: 'POST',
            url: url + '/move',
            headers: headers('host'),
            payload: { version: 0, move: 'call' },
          })
        ).statusCode,
      ).toBe(409);
      const move = await app.inject({
        method: 'POST',
        url: url + '/move',
        headers: headers('host'),
        payload: { version: first.version, move: 'call' },
      });
      expect(move.statusCode).toBe(200);
      expect(move.json().hand.moves).toEqual([]);
      expect(
        (await app.inject({ method: 'POST', url: url + '/resign', headers: headers('stranger') }))
          .statusCode,
      ).toBe(403);
      const resigned = await app.inject({
        method: 'POST',
        url: url + '/resign',
        headers: headers('host'),
      });
      expect(resigned.json()).toMatchObject({
        endedBy: 0,
        hand: { moves: [], next: false, stacks: [0, 1000], pot: 0, bets: [0, 0] },
      });
      const retry = await app.inject({
        method: 'POST',
        url: url + '/resign',
        headers: headers('host'),
      });
      expect(retry.json().version).toBe(resigned.json().version);
      expect((await app.inject({ url, headers: headers('friend') })).json().endedBy).toBe(0);
      expect(
        (
          await app.inject({
            method: 'POST',
            url: url + '/move',
            headers: headers('friend'),
            payload: { version: resigned.json().version, move: 'check' },
          })
        ).statusCode,
      ).toBe(409);
    } finally {
      await app.close();
    }
  });
});
