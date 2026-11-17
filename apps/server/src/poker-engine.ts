import { randomInt } from 'node:crypto';

export type Seat = 0 | 1;
export type Move = 'fold' | 'check' | 'call' | 'raise';
export type Hand = {
  deck: number[];
  cards: [number[], number[]];
  board: number[];
  dealer: Seat;
  turn: Seat;
  stacks: [number, number];
  bets: [number, number];
  pot: number;
  street: number;
  passes: number;
  raises: number;
  winner?: Seat | 'tie';
  showdown: boolean;
};
export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

function scoreFive(cards: number[]) {
  const ranks = cards.map((card) => (card % 13) + 2).sort((a, b) => b - a);
  const distinct = [...new Set(ranks)];
  const flush = cards.every((card) => Math.floor(card / 13) === Math.floor(cards[0] / 13));
  const straight =
    distinct.length === 5 && distinct[0] - distinct[4] === 4
      ? distinct[0]
      : distinct.join(',') === '14,5,4,3,2'
        ? 5
        : 0;
  const groups = distinct
    .map((rank) => [ranks.filter((value) => value === rank).length, rank])
    .sort(([ac, ar], [bc, br]) => bc - ac || br - ar);
  const [first, second] = groups;
  const order = groups.map((group) => group[1]);
  let values: number[];
  if (straight && flush) values = [8, straight];
  else if (first[0] === 4) values = [7, ...order];
  else if (first[0] === 3 && second[0] === 2) values = [6, ...order];
  else if (flush) values = [5, ...ranks];
  else if (straight) values = [4, straight];
  else if (first[0] === 3) values = [3, ...order];
  else if (first[0] === 2 && second[0] === 2) values = [2, ...order];
  else if (first[0] === 2) values = [1, ...order];
  else values = [0, ...ranks];
  return values.reduce((sum, value, i) => sum + value * 15 ** (5 - i), 0);
}

export function bestHand(cards: number[]) {
  let score = 0;
  for (let i = 0; i < cards.length; i++)
    for (let j = i + 1; j < cards.length; j++)
      score = Math.max(score, scoreFive(cards.filter((_, index) => index !== i && index !== j)));
  return score;
}

function dealStreet(hand: Hand) {
  hand.deck.pop();
  const count = hand.street === 1 ? 3 : 1;
  for (let i = 0; i < count; i++) hand.board.push(hand.deck.pop()!);
}

function settle(hand: Hand, winner: Seat | 'tie') {
  const excess = hand.bets[0] - hand.bets[1];
  const all = hand.pot + hand.bets[0] + hand.bets[1];
  const refund = Math.abs(excess);
  if (refund) hand.stacks[excess > 0 ? 0 : 1] += refund;
  const awarded = all - refund;
  if (winner === 'tie') {
    hand.stacks[0] += Math.floor(awarded / 2);
    hand.stacks[1] += Math.floor(awarded / 2);
    hand.stacks[other(hand.dealer)] += awarded % 2;
  } else hand.stacks[winner] += awarded;
  hand.pot = awarded;
  hand.bets = [0, 0];
  hand.winner = winner;
}

function nextStreet(hand: Hand) {
  if (hand.street === 3 || hand.stacks.includes(0)) {
    while (hand.street < 3) {
      hand.street++;
      dealStreet(hand);
    }
    const left = bestHand([...hand.board, ...hand.cards[0]]);
    const right = bestHand([...hand.board, ...hand.cards[1]]);
    hand.showdown = true;
    settle(hand, left === right ? 'tie' : left > right ? 0 : 1);
    return;
  }
  hand.pot += hand.bets[0] + hand.bets[1];
  hand.bets = [0, 0];
  hand.street++;
  dealStreet(hand);
  hand.turn = other(hand.dealer);
  hand.passes = 0;
  hand.raises = 0;
}

export function startHand(dealer: Seat, stacks: [number, number]): Hand {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const hand: Hand = {
    deck,
    cards: [[deck.pop()!], [deck.pop()!]],
    board: [],
    dealer,
    turn: dealer,
    stacks: [...stacks],
    bets: [0, 0],
    pot: 0,
    street: 0,
    passes: 0,
    raises: 0,
    showdown: false,
  };
  hand.cards[0].push(deck.pop()!);
  hand.cards[1].push(deck.pop()!);
  for (const seat of [0, 1] as const) {
    hand.bets[seat] = Math.min(hand.stacks[seat], seat === dealer ? 5 : 10);
    hand.stacks[seat] -= hand.bets[seat];
  }
  if (!hand.stacks[dealer] && hand.bets[dealer] <= hand.bets[other(dealer)]) nextStreet(hand);
  return hand;
}

export function legalMoves(hand: Hand, seat: Seat): Move[] {
  if (hand.winner !== undefined || hand.turn !== seat) return [];
  const opponent = other(seat);
  const owed = Math.max(0, hand.bets[opponent] - hand.bets[seat]);
  const possible: Move[] = owed ? ['fold', 'call'] : ['check'];
  if (hand.raises < 4 && hand.stacks[seat] > owed && hand.stacks[opponent] > 0)
    possible.push('raise');
  return possible;
}
export function play(hand: Hand, seat: Seat, move: Move) {
  if (!legalMoves(hand, seat).includes(move)) return false;
  const opponent = other(seat);
  if (move === 'fold') {
    settle(hand, opponent);
    return true;
  }
  const owed = Math.max(0, hand.bets[opponent] - hand.bets[seat]);
  if (move !== 'check') {
    const raise = hand.street < 2 ? 10 : 20;
    const effective = hand.stacks[opponent] + owed;
    const amount = Math.min(hand.stacks[seat], move === 'call' ? owed : effective, owed + raise);
    hand.stacks[seat] -= amount;
    hand.bets[seat] += amount;
  }
  if (move === 'raise') {
    hand.raises++;
    hand.passes = 1;
  } else hand.passes++;
  if ((hand.stacks.includes(0) && move !== 'raise') || hand.passes >= 2) nextStreet(hand);
  else hand.turn = opponent;
  return true;
}
