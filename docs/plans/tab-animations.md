# План 4: Анімації для табів

## 1. Мета

Додати плавні, легкі та доступні анімації перемикання табів і панелей вмісту по всьому інтерфейсу з дотриманням дизайн-токенів проєкту та режимів зменшеного руху (`prefers-reduced-motion`, `data-motion="reduced"`, `data-power-save="active"`).

## 2. Аналіз поточного стану

### Токени руху в дизайн-системі
- `src/assets/scss/_variables.scss`:
  - `--anim-duration-fast: 150ms`
  - `--anim-duration-normal: 240ms`
  - `--anim-duration-slow: 350ms`
  - `--anim-ease-standard`, `--anim-ease-spring`, `--anim-ease-bounce`
  - `--anim-scale-click: scale(0.97)`
- `src/assets/scss/_base.scss`:
  - уже містить правила для `@media (prefers-reduced-motion: reduce)`, `:root[data-motion="reduced"]` та `:root[data-power-save="active"]`.

### Інвентаризація табів у застосунку
1. **`SectionTabs`** (`src/shared/ui/SectionTabs.tsx`, `src/assets/components/SectionTabs.css`) — має 2 варіанти оформлення:
   - **Сторінка сесії** (`src/pages/session/ui/SessionPage.tsx`, `src/assets/components/SessionView.css`): вкладки з нижнім підкресленням (`border-bottom: 2px solid ...`).
   - **Сторінка кампанії** (`src/pages/campaign/ui/CampaignPage.tsx`, `src/assets/components/CampaignView.css`): сегментована пігулка (`--panel` поверх `--panel-soft`).
2. **`RulesReferenceModalView`** (`src/widgets/rules-reference-modal/ui/RulesReferenceModalView.tsx`, `src/assets/components/RulesReferenceModalContent.css`): `role="tablist"` у стилі сегментованої пігулки (зараз зовсім без анімацій/transition).
3. **`ImageGallery__tabs`** (`src/features/images/ui/ImageGalleryView.tsx`, `src/assets/components/ImageGallery.css`): горизонтальні вкладки категорій галереї (без анімацій переходів).
4. **`NoteViewMode`** (`src/shared/ui/NoteViewMode.tsx`, `src/assets/components/NoteViewMode.css`): компактний перемикач режимів (`Список / Граф`, `Усі нотатки / Одна нотатка`).

## 3. Кроки виконання

### Крок 1. Ковзний індикатор активного таба (`SectionTabs` і `RulesReferenceModalView`)
Реалізувати ковзний індикатор на псевдоелементі `::before` контейнера табів без зміни розмірів самих кнопок (`padding`, `border-width`, `font-size`, `font-weight` не змінюються між активним і неактивним станом):
1. **Підхід через CSS Anchor Positioning (або `transform` + `ResizeObserver` — уточнити за вимогами до Firefox):**
   - Генерувати унікальне ім'я якоря на екземпляр табліста через `useId()` (наприклад, `--tabs-active-<id>`), щоб кілька `SectionTabs` на сторінці не конфліктували, і передавати його через CSS-змінну або inline `style`.
   - На активній кнопці `[aria-selected="true"]` задавати `anchor-name`.
   - На `::before` контейнера задавати `position: absolute; position-anchor: ...;` і позиціонувати через логічні властивості `inset-inline-start: anchor(self-start)` та `inset-inline-end: anchor(self-end)` (а також `inset-block-*`).
   - **У варіанті з підкресленням (сесія):** малювати лінію через `border-block-end: 2px solid var(--accent)` (а не через `background`/`box-shadow`, щоб індикатор не зникав у forced-colors mode).
   - **У pill-варіанті (кампанія, `RulesReferenceModalContent`):** ковзна підкладка з `background: var(--panel)`, `border: 1px solid var(--border)` та `border-radius: var(--radius-md)` на `z-index: 0` під кнопками (`z-index: 1`).
   - Додати `@media (prefers-reduced-motion: no-preference)` для `transition: inset var(--anim-duration-normal) var(--anim-ease-spring)`.
   - Додати `@supports not (position-anchor: --x)` fallback зі статичним `border-block-end` / `background` на `[aria-selected="true"]`.
   - *Примітка:* анімація `anchor()` ще має обмежену підтримку в Firefox (індикатор позиціонується точно, але переходить без ковзання). Якщо потрібне плавне ковзання і в Firefox — замінити/доповнити `anchor()` вимірюванням `offsetLeft`/`offsetWidth` у `useLayoutEffect` + `ResizeObserver` із GPU-анімацією `transform: translateX(...)` / `scaleX(...)` через CSS-змінні.

### Крок 2. Анімація появи активної панелі (`[role="tabpanel"]`) і контекстних дій
1. У `src/assets/components/CampaignView.css` та `src/assets/components/SessionView.css` додати compositor-only keyframe-анімацію для `[role="tabpanel"]:not([hidden])` усередині `@media (prefers-reduced-motion: no-preference)`:
   - початковий стан: `opacity: 0; transform: translateY(4px);`
   - кінцевий стан: `opacity: 1; transform: none;`
   - тривалість `var(--anim-duration-fast)`–`var(--anim-duration-normal)`, крива `var(--anim-ease-spring)`.
   - Фінальне значення `transform: none` гарантує, що панель не створить постійний containing block для `position: fixed` елементів усередині.
2. Перевірити `CampaignView.css`, щоб переконатися, що `.CampaignView__navigationActions` (кнопки створення/перемикача праворуч від табів) теж з'являються з м'яким `fade-in` при зміні секції.
3. Додати тактильний мікро-відгук на кнопки табів (плавні `color`, `background-color`, `border-color`, легкий `:active` scale без зсуву сусідніх елементів).

### Крок 3. Плавний автоскрол та інші таби інтерфейсу
1. У `src/shared/ui/useRevealSelectedTab.ts` замінити різкий стрибок `container.scrollLeft += ...` на плавну прокрутку (`container.scrollTo({ left, behavior })`), перевіряючи `(prefers-reduced-motion: reduce)` та `document.documentElement.dataset.motion === "reduced"` / `dataset.powerSave === "active"` (де `behavior` має бути `"auto"`).
2. У `src/assets/components/ImageGallery.css` додати `transition` для `.ImageGallery__tabButton` (`color`, `background-color`, `border-color`, `transform` на `:active`).
3. У `src/assets/components/NoteViewMode.css` додати плавний перехід стану кнопок перемикача.

### Крок 4. Перевірка сумісності з режимами зменшеного руху
Переконатися, що при ввімкненні:
- системного `prefers-reduced-motion: reduce`;
- налаштування застосунку `data-motion="reduced"`;
- режиму економії енергії `data-power-save="active"`;
усі просторові анімації вимкнені або миттєві, індикатор активного таба чітко відображається, а вміст панелей не залишається прихованим (`opacity: 1`).

## 4. Верифікація

1. Запустити `npm run typecheck`, `npm run lint`, `npm run check:performance`, `npm test`.
2. Перевірити вручну у браузері:
   - `CampaignPage` (`SectionTabs` у pill-режимі) — перемикання мишею та стрілками (`ArrowLeft` / `ArrowRight` / `Home` / `End`);
   - `SessionPage` (`SectionTabs` у underline-режимі) — перемикання табів і плавна поява секцій;
   - `RulesReferenceModal` — перемикання вкладок довідника правил;
   - `ImageGallery` — перемикання категорій;
   - вузький екран (мобільний viewport) — горизонтальний скрол табів і плавне прокручування активного таба у видиму область;
   - світла та темна теми, а також режими зменшеного руху й економії енергії;
   - перевірка, що дропдауни/попапи/модалки всередині таб-панелей не обрізаються й не зсуваються після завершення анімації.
