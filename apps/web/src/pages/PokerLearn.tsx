import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function PokerLearn() {
  const { i18n } = useTranslation();
  const uk = i18n.language === 'uk';
  const [answer, setAnswer] = useState<number>();
  const ranks = uk
    ? [
        'Стріт-флеш',
        'Каре',
        'Фул-хаус',
        'Флеш',
        'Стріт',
        'Трійка',
        'Дві пари',
        'Пара',
        'Старша карта',
      ]
    : [
        'Straight flush',
        'Four of a kind',
        'Full house',
        'Flush',
        'Straight',
        'Three of a kind',
        'Two pair',
        'Pair',
        'High card',
      ];
  return (
    <article className="shop-document">
      <h1>Texas Hold’em</h1>
      <section>
        <h2>{uk ? 'Роздача' : 'A hand'}</h2>
        <p>
          {uk
            ? 'Кожен отримує дві закриті карти. На стіл відкривають три карти (флоп), четверту (терн) і п’яту (рівер). На шоудауні перемагає найкраща комбінація з п’яти карт із семи доступних.'
            : 'Each player gets two private cards. Three community cards open on the flop, one on the turn and one on the river. At showdown, the best five of seven available cards win.'}
        </p>
        <p>
          {uk
            ? 'У грі на двох дилер ставить малий блайнд 5 і ходить першим до флопу. Суперник ставить 10 і ходить першим на наступних вулицях. Фіксований крок ставки — 10 до терну й 20 від терну.'
            : 'Heads-up, the dealer posts the 5 small blind and acts first before the flop. The other player posts 10 and acts first on later streets. Fixed bets are 10 before the turn and 20 from the turn onward.'}
        </p>
      </section>
      <section>
        <h2>{uk ? 'Комбінації від найсильнішої' : 'Hands from strongest to weakest'}</h2>
        <ol>
          {ranks.map((rank) => (
            <li key={rank}>{rank}</li>
          ))}
        </ol>
      </section>
      <section>
        <h2>{uk ? 'Задача' : 'Practice'}</h2>
        <p>
          {uk
            ? 'Яка комбінація у п’яти карт однієї масті, що не йдуть поспіль?'
            : 'What hand is five cards of the same suit that are not consecutive?'}
        </p>
        <div className="shop-order-controls">
          {[3, 4, 5].map((index) => (
            <button
              key={index}
              className="button secondary"
              aria-pressed={answer === index}
              onClick={() => setAnswer(index)}
            >
              {ranks[index]}
            </button>
          ))}
        </div>
        {answer !== undefined && (
          <p role="status">
            {answer === 3
              ? uk
                ? 'Правильно: флеш.'
                : 'Correct: a flush.'
              : uk
                ? 'Спробуй ще раз.'
                : 'Try again.'}
          </p>
        )}
      </section>
      <Link className="button primary" to="/games/poker">
        {uk ? 'Грати' : 'Play'}
      </Link>
    </article>
  );
}
