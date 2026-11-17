export type Language = 'uk' | 'en';
export type Category = 'sets' | 'boards' | 'accessories' | 'merch';
export type Product = {
  id: string;
  category: Category;
  price: number;
  name: Record<Language, string>;
  description: Record<Language, string>;
  image: string;
  game?: 'chess' | 'checkers' | 'wayline' | 'poker';
};

const entries: Omit<Product, 'image'>[] = [
  {
    id: 'classic',
    category: 'sets',
    price: 1990,
    name: { uk: 'Шахи Playboard Classic', en: 'Playboard Classic Chess' },
    description: {
      uk: 'Дерев’яна дошка 40 × 40 см та 32 фігури.',
      en: '40 × 40 cm wooden board and 32 pieces.',
    },
    game: 'chess',
  },
  {
    id: 'travel',
    category: 'sets',
    price: 1090,
    name: { uk: 'Дорожні магнітні шахи', en: 'Magnetic Travel Chess' },
    description: {
      uk: 'Складана дошка 24 × 24 см з магнітними фігурами.',
      en: '24 × 24 cm folding board with magnetic pieces.',
    },
    game: 'chess',
  },
  {
    id: 'draughts',
    category: 'sets',
    price: 1190,
    name: { uk: 'Шашки Playboard', en: 'Playboard Draughts' },
    description: {
      uk: 'Дошка 8 × 8 та 24 фішки з гравіюванням.',
      en: '8 × 8 board and 24 engraved discs.',
    },
    game: 'checkers',
  },
  {
    id: 'wayline',
    category: 'sets',
    price: 1390,
    name: { uk: 'Wayline — настільний набір', en: 'Wayline Board Set' },
    description: {
      uk: 'Дошка 5 × 5, фігури та картки руху.',
      en: '5 × 5 board, pieces and movement cards.',
    },
    game: 'wayline',
  },
  {
    id: 'poker',
    category: 'sets',
    price: 1490,
    name: { uk: 'Покерний набір Playboard', en: 'Playboard Poker Set' },
    description: {
      uk: 'Фішки, дві колоди карт і кейс для зберігання.',
      en: 'Poker chips, two decks and a storage case.',
    },
    game: 'poker',
  },
  {
    id: 'board',
    category: 'boards',
    price: 790,
    name: { uk: 'Двостороння ігрова дошка', en: 'Double-sided Game Board' },
    description: {
      uk: 'Дерев’яна дошка 40 × 40 см із двома палітрами.',
      en: '40 × 40 cm wooden board with two finishes.',
    },
  },
  {
    id: 'pieces',
    category: 'boards',
    price: 690,
    name: { uk: 'Шахові фігури', en: 'Chess Pieces' },
    description: { uk: '32 фігури з фетровими підкладками.', en: '32 felt-bottomed chess pieces.' },
  },
  {
    id: 'discs',
    category: 'boards',
    price: 340,
    name: { uk: 'Комплект шашок', en: 'Draughts Pieces' },
    description: {
      uk: '24 фішки діаметром 30 мм у мішечку.',
      en: '24 discs, 30 mm wide, in a drawstring pouch.',
    },
  },
  {
    id: 'clock',
    category: 'accessories',
    price: 1290,
    name: { uk: 'Ігровий годинник', en: 'Game Clock' },
    description: {
      uk: 'Цифровий таймер для бліцу, рапіду й класики.',
      en: 'Digital timer for blitz, rapid and classical games.',
    },
  },
  {
    id: 'case',
    category: 'accessories',
    price: 490,
    name: { uk: 'Чохол для дошки', en: 'Board Sleeve' },
    description: {
      uk: 'М’який чохол для дошок до 40 см.',
      en: 'Padded zip sleeve for boards up to 40 cm.',
    },
  },
  {
    id: 'notebook',
    category: 'accessories',
    price: 190,
    name: { uk: 'Блокнот для партій', en: 'Game Journal' },
    description: {
      uk: 'Розмітка для запису 50 партій.',
      en: 'A scorebook with room for 50 games.',
    },
  },
  {
    id: 'cap',
    category: 'merch',
    price: 590,
    name: { uk: 'Кепка Playboard', en: 'Playboard Cap' },
    description: {
      uk: 'Бавовняна кепка з вишитою монограмою.',
      en: 'Cotton cap with an embroidered monogram.',
    },
  },
  {
    id: 'tote',
    category: 'merch',
    price: 390,
    name: { uk: 'Сумка Playboard', en: 'Playboard Tote' },
    description: {
      uk: 'Щільна бавовняна сумка 38 × 42 см.',
      en: '38 × 42 cm heavyweight cotton tote.',
    },
  },
];
export const products: Product[] = entries.map((item) => ({
  ...item,
  image: '/shop/' + item.id + (['case', 'wayline'].includes(item.id) ? '.svg' : '.webp'),
}));
