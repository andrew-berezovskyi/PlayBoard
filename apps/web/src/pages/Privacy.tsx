import { useTranslation } from 'react-i18next';

const uk = [
  [
    'Акаунт і гра',
    'Playboard зберігає електронну адресу, ім’я користувача, хеш пароля, налаштування профілю, ігрову історію та прогрес. Нік, обраний прапор і аватар можуть бути видимі іншим гравцям відповідно до налаштувань профілю.',
  ],
  [
    'Файли cookie і браузер',
    'Cookie підтримують вхід, гостьову гру та захист акаунта. Мова, тема й кошик зберігаються в браузері. Кошик містить ідентифікатори товарів та кількість.',
  ],
  [
    'Замовлення',
    'Магазин працює в навчальному режимі. Списання коштів і відправлення не відбуваються. Для оформлення зберігаються ПІБ і телефон отримувача, позиції, суми, населений пункт і пункт видачі. Контактні дані доступні уповноваженим адміністраторам для обробки замовлення. Власник бачить свої замовлення, а адміністратор може змінювати їхні статуси. LiqPay Sandbox отримує номер і суму замовлення для тестової оплати. Запит до довідника Нової пошти містить пошуковий текст або ідентифікатор населеного пункту.',
  ],
  [
    'Інфраструктура та керування даними',
    'Платформа використовує Render для хостингу, Neon для бази даних і Brevo для службової пошти. Профіль і сесії можна налаштувати в акаунті. Видалення акаунта прибирає прив’язані замовлення. Для питань щодо даних звернися до власника репозиторію Playboard.',
  ],
];
const en = [
  [
    'Account and play',
    'Playboard stores your email address, username, password hash, profile settings, match history and progress. Other players can see your username, selected flag and avatar according to your profile settings.',
  ],
  [
    'Cookies and browser storage',
    'Cookies support sign-in, guest play and account security. Your browser stores language, theme and cart preferences. The cart contains product IDs and quantities.',
  ],
  [
    'Orders',
    'The store runs in a learning environment. It does not charge customers or ship products. Orders store the recipient full name and phone, products, totals, the selected settlement and pickup point. Authorized administrators can view recipient details to process orders. Account holders can see their orders, and authorized staff can update order statuses. LiqPay Sandbox receives the order ID and amount for test payment. Nova Poshta receives the settlement search text or identifier for pickup-point lookup.',
  ],
  [
    'Infrastructure and data controls',
    'Playboard uses Render for hosting, Neon for database storage and Brevo for service emails. Your account settings let you manage your profile and sessions. Deleting your account removes linked orders. Contact the Playboard repository owner with questions about your data.',
  ],
];

export default function Privacy() {
  const { i18n } = useTranslation();
  const isUk = i18n.language === 'uk';
  return (
    <article className="shop-document">
      <h1>{isUk ? 'Політика конфіденційності' : 'Privacy policy'}</h1>
      <p>
        <time dateTime="2026-11-17">{isUk ? '17 листопада 2026' : '17 November 2026'}</time>
      </p>
      {(isUk ? uk : en).map(([title, description]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{description}</p>
        </section>
      ))}
      <p>
        <a href="/shop/photo-credits.txt">
          {isUk ? 'Авторство фотографій' : 'Photography credits'}
        </a>
      </p>
      <a href="https://github.com/andrew-berezovskyi/playboard">
        {isUk ? 'Репозиторій Playboard' : 'Playboard repository'}
      </a>
    </article>
  );
}
