-- One canonical catalogue for PHP reads and TypeScript order pricing.
CREATE TABLE shop_products (
 id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9-]{0,29}$'),
 category text NOT NULL CHECK (category IN ('sets','boards','accessories','merch')),
 price integer NOT NULL CHECK (price BETWEEN 1 AND 1000000),
 name jsonb NOT NULL CHECK (jsonb_typeof(name)='object' AND name ?& ARRAY['uk','en']),
 description jsonb NOT NULL CHECK (jsonb_typeof(description)='object' AND description ?& ARRAY['uk','en']),
 image text NOT NULL CHECK (image ~ '^/shop/[a-z0-9-]+[.](webp|svg|png|jpg)$'),
 game text NOT NULL DEFAULT '' CHECK (game IN ('','chess','checkers','wayline','poker')),
 sort_order integer NOT NULL DEFAULT 0,
 active boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- The restricted production login is provisioned by the operator, never with a committed password.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='playboard_catalog') THEN
    GRANT USAGE ON SCHEMA public TO playboard_catalog;
    GRANT SELECT ON shop_products TO playboard_catalog;
  END IF;
END $$;
INSERT INTO shop_products(id,category,price,name,description,image,game,sort_order) VALUES
('classic','sets','1990','{"uk":"Шахи Playboard Classic","en":"Playboard Classic Chess"}','{"uk":"Дерев’яна дошка 40 × 40 см та 32 фігури.","en":"40 × 40 cm wooden board and 32 pieces."}','/shop/classic.webp','chess','0'),
('travel','sets','1090','{"uk":"Дорожні магнітні шахи","en":"Magnetic Travel Chess"}','{"uk":"Складана дошка 24 × 24 см з магнітними фігурами.","en":"24 × 24 cm folding board with magnetic pieces."}','/shop/travel.webp','chess','1'),
('draughts','sets','1190','{"uk":"Шашки Playboard","en":"Playboard Draughts"}','{"uk":"Дошка 8 × 8 та 24 фішки з гравіюванням.","en":"8 × 8 board and 24 engraved discs."}','/shop/draughts.webp','checkers','2'),
('wayline','sets','1390','{"uk":"Wayline — настільний набір","en":"Wayline Board Set"}','{"uk":"Дошка 5 × 5, фігури та картки руху.","en":"5 × 5 board, pieces and movement cards."}','/shop/wayline.svg','wayline','3'),
('poker','sets','1490','{"uk":"Покерний набір Playboard","en":"Playboard Poker Set"}','{"uk":"Фішки, дві колоди карт і кейс для зберігання.","en":"Poker chips, two decks and a storage case."}','/shop/poker.webp','poker','4'),
('board','boards','790','{"uk":"Двостороння ігрова дошка","en":"Double-sided Game Board"}','{"uk":"Дерев’яна дошка 40 × 40 см із двома палітрами.","en":"40 × 40 cm wooden board with two finishes."}','/shop/board.webp','','5'),
('pieces','boards','690','{"uk":"Шахові фігури","en":"Chess Pieces"}','{"uk":"32 фігури з фетровими підкладками.","en":"32 felt-bottomed chess pieces."}','/shop/pieces.webp','','6'),
('discs','boards','340','{"uk":"Комплект шашок","en":"Draughts Pieces"}','{"uk":"24 фішки діаметром 30 мм у мішечку.","en":"24 discs, 30 mm wide, in a drawstring pouch."}','/shop/discs.webp','','7'),
('clock','accessories','1290','{"uk":"Ігровий годинник","en":"Game Clock"}','{"uk":"Цифровий таймер для бліцу, рапіду й класики.","en":"Digital timer for blitz, rapid and classical games."}','/shop/clock.webp','','8'),
('case','accessories','490','{"uk":"Чохол для дошки","en":"Board Sleeve"}','{"uk":"М’який чохол для дошок до 40 см.","en":"Padded zip sleeve for boards up to 40 cm."}','/shop/case.svg','','9'),
('notebook','accessories','190','{"uk":"Блокнот для партій","en":"Game Journal"}','{"uk":"Розмітка для запису 50 партій.","en":"A scorebook with room for 50 games."}','/shop/notebook.webp','','10'),
('cap','merch','590','{"uk":"Кепка Playboard","en":"Playboard Cap"}','{"uk":"Бавовняна кепка з вишитою монограмою.","en":"Cotton cap with an embroidered monogram."}','/shop/cap.webp','','11'),
('tote','merch','390','{"uk":"Сумка Playboard","en":"Playboard Tote"}','{"uk":"Щільна бавовняна сумка 38 × 42 см.","en":"38 × 42 cm heavyweight cotton tote."}','/shop/tote.webp','','12');
