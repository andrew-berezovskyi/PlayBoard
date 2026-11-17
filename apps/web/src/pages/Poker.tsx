import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError, ensurePlayer } from '../api';
import '../poker.css';

type Move = 'fold' | 'check' | 'call' | 'raise';
type Room = {
  version: number;
  seat: 0 | 1;
  players: string[];
  hand: null | {
    stacks: [number, number];
    bets: [number, number];
    board: number[];
    cards: number[];
    opponent: number[] | null;
    winner?: 0 | 1 | 'tie';
    moves: Move[];
    pot: number;
    dealer: number;
    street: number;
    turn: number;
    next: boolean;
  };
};
const words = {
  uk: {
    create: 'Створити приватний стіл',
    join: 'Приєднатися',
    waiting: 'Очікуємо друга',
    invite: 'Посилання для друга',
    copy: 'Копіювати',
    copied: 'Скопійовано',
    bank: 'Банк',
    you: 'Ти',
    rival: 'Суперник',
    next: 'Наступна роздача',
    turn: 'Твоя черга',
    wait: 'Хід суперника',
    win: 'Ти виграв(-ла) роздачу',
    lost: 'Суперник виграв роздачу',
    tie: 'Банк розділено',
    done: 'Стіл завершено',
    fold: 'Скинути',
    check: 'Чек',
    call: 'Зрівняти',
    raise: 'Підняти',
    fail: 'Не вдалося виконати дію.',
    full: 'За столом уже двоє гравців.',
    expired: 'Стіл закрито або посилання недійсне.',
  },
  en: {
    create: 'Create private table',
    join: 'Join table',
    waiting: 'Waiting for a friend',
    invite: 'Invitation link',
    copy: 'Copy',
    copied: 'Copied',
    bank: 'Pot',
    you: 'You',
    rival: 'Opponent',
    next: 'Next hand',
    turn: 'Your turn',
    wait: 'Opponent’s turn',
    win: 'You won the hand',
    lost: 'Opponent won the hand',
    tie: 'Split pot',
    done: 'Table finished',
    fold: 'Fold',
    check: 'Check',
    call: 'Call',
    raise: 'Raise',
    fail: 'The action could not be completed.',
    full: 'The table already has two players.',
    expired: 'The table closed or the invitation is invalid.',
  },
};
function Cards({ cards, hidden = false }: { cards: number[]; hidden?: boolean }) {
  return (
    <div className="poker-cards">
      {cards.map((card, index) => {
        const suit = Math.floor(card / 13);
        return (
          <span
            className={
              'poker-card' + (hidden ? ' card-back' : suit === 1 || suit === 2 ? ' card-red' : '')
            }
            key={index}
          >
            {hidden ? 'P.' : '23456789TJQKA'[card % 13].replace('T', '10') + '♣♦♥♠'[suit]}
          </span>
        );
      })}
    </div>
  );
}

export default function Poker() {
  const { code } = useParams();
  const { i18n } = useTranslation();
  const t = words[i18n.language === 'uk' ? 'uk' : 'en'];
  const navigate = useNavigate();
  const [room, setRoom] = useState<Room | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const active = !!room;
  const [resume, setResume] = useState<string | null>(null);
  useEffect(() => {
    if (code) return;
    let current = true;
    void ensurePlayer()
      .then(() => api<{ code: string | null }>('/poker/resume'))
      .then((result) => {
        if (current) setResume(result.code);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [code]);
  useEffect(() => {
    if (!code) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        await ensurePlayer();
        const result = await api<Room>('/poker/rooms/' + code);
        if (alive)
          setRoom((current) => (!current || result.version >= current.version ? result : current));
      } catch (cause) {
        if (alive && cause instanceof ApiError && cause.code === 'NOT_FOUND') {
          setError('NOT_FOUND');
          setRoom(null);
        }
      }
      if (alive && active) timer = setTimeout(load, 2500);
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code, active]);
  async function submit(action: 'create' | 'join' | 'next' | Move) {
    setBusy(true);
    setError('');
    try {
      await ensurePlayer();
      if (action === 'create') {
        const result = await api<{ code: string }>('/poker/rooms', {});
        navigate('/poker/' + result.code);
      } else {
        const path = '/poker/rooms/' + code;
        const result = await (action === 'join'
          ? api<Room>(path + '/join', {})
          : api<Room>(path + '/move', { version: room?.version, move: action }));
        setRoom((current) => (!current || result.version >= current.version ? result : current));
      }
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.code : 'UNKNOWN');
    } finally {
      setBusy(false);
    }
  }
  const opponent = room?.seat === 0 ? 1 : 0;
  const hand = room?.hand;
  const message =
    hand?.winner === 'tie'
      ? t.tie
      : hand?.winner !== undefined
        ? hand.winner === room?.seat
          ? t.win
          : t.lost
        : hand?.turn === room?.seat
          ? t.turn
          : t.wait;
  return (
    <section className="poker-page">
      <h1>Texas Hold’em</h1>
      {error && (
        <p role="alert" className="notice error">
          {error === 'NOT_FOUND' ? t.expired : error === 'ROOM_FULL' ? t.full : t.fail}
        </p>
      )}
      {!code && resume && (
        <button className="button secondary" onClick={() => navigate('/poker/' + resume)}>
          {i18n.language === 'uk' ? 'Повернутися до столу' : 'Resume table'}
        </button>
      )}
      {!code && (
        <button className="button primary" disabled={busy} onClick={() => void submit('create')}>
          {t.create}
        </button>
      )}
      {code && !room && error !== 'NOT_FOUND' && (
        <button className="button primary" disabled={busy} onClick={() => void submit('join')}>
          {t.join}
        </button>
      )}
      {room && !hand && (
        <div className="poker-wait">
          <h2>{t.waiting}</h2>
          <label>
            {t.invite}
            <input readOnly value={window.location.href} />
          </label>
          <button
            className="button secondary"
            onClick={() =>
              void navigator.clipboard
                .writeText(window.location.href)
                .then(() => setCopied(true))
                .catch(() => setCopied(false))
            }
          >
            {copied ? t.copied : t.copy}
          </button>
        </div>
      )}
      {room && hand && (
        <div className="poker-table">
          <div className="poker-seat">
            <strong>{room.players[opponent] || t.rival}</strong>
            <span>
              {hand.stacks[opponent]} {hand.dealer === opponent && '· D'}
            </span>
          </div>
          <Cards cards={hand.opponent ?? [0, 0]} hidden={!hand.opponent} />
          <div className="poker-board">
            <span>
              {t.bank} <strong>{hand.pot + hand.bets[0] + hand.bets[1]}</strong>
            </span>
            <Cards cards={hand.board} />
          </div>
          <Cards cards={hand.cards} />
          <div className="poker-seat">
            <strong>{t.you}</strong>
            <span>
              {hand.stacks[room.seat]} {hand.dealer === room.seat && '· D'}
            </span>
          </div>
          <p role="status">{message}</p>
          <div className="poker-actions">
            {hand.moves.map((move) => (
              <button
                key={move}
                className="button secondary"
                disabled={busy}
                onClick={() => void submit(move)}
              >
                {t[move]}
                {move === 'call'
                  ? ' ' +
                    Math.min(hand.stacks[room.seat], hand.bets[opponent] - hand.bets[room.seat])
                  : ''}
              </button>
            ))}
            {hand.next && (
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void submit('next')}
              >
                {t.next}
              </button>
            )}
            {hand.winner !== undefined && !hand.next && <span>{t.done}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
