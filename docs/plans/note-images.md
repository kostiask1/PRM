# План 2: Додавання зображень до нотаток

## 1. Мета

Надати користувачу можливість прикріплювати зображення до нотаток (завантаження нового файлу або вибір із галереї), переглядати їх, замінювати чи видаляти, зі збереженням сумісності з галереєю, AI-патчами, історією та резервними копіями.

## 2. Аналіз поточної архітектури

### Що вже є в проєкті
- У `DATA_STRUCTURES.md` уже задокументована папка зображень для нотаток: `notes/<file>` (під `images/<source>/notes/<file>`).
- У `src/features/images/imageGalleryConfig.ts` уже зареєстрована категорія `{ id: "notes", label: "Notes", icon: "file" }`.
- У `src/features/images/model/imageAssetField.ts` є мапа `TARGET_PRESETS`, куди природно додається таргет `"note": { category: "notes", subcategory: "" }`.

### Архітектурні варіанти реалізації
- **Варіант A (рекомендований — вкладення на картці нотатки `images?: string[]`):**
  - Нотатка зберігає масив URL зображень (`images?: string[]`).
  - У шапці `NoteCard` (і в `NoteCard__simpleActions` для спрощеного режиму) додається компактна кнопка з іконкою `image` для вибору/завантаження зображення (`target="note"`), щоб порожні нотатки не захаращувались великими dropzone-блоками.
  - Прикріплені зображення відображаються компактною стрічкою/сіткою мініатюр усередині `NoteCardBody` з переглядом у `Modal`, ПКМ-заміною через галерею (або кліком на заміну) та видаленням.
  - Не ламає Lexical Markdown, автозбереження тексту, підсвітку AI-дифів та прев'ю у лівому списку нотаток.
- **Варіант B (альтернатива — inline-зображення в Lexical Markdown):**
  - Потребує кастомного `ImageNode` та Markdown-трансформера в `src/features/editor/ui/EditableField.tsx`, очищення прев'ю-тексту в `getNoteListPreview`, обробки в `CampaignOverview` і `AiResponseNoteDiff`, а також впливає на всі інші поля `EditableField`.

*Подальші кроки розписано для рекомендованого **Варіанта A**.*

### Виявлені приховані залежності (обов'язкові до оновлення)
1. **Оновлення посилань на зображення при перейменуванні/переміщенні в галереї (`server/storage.js`):**
   - `updateCampaignSessionImageReferences` уже використовує `replaceSerializedImageUrls` і автоматично оновить URL усередині нотаток сесій та сцен.
   - Натомість `updateCampaignMetadataImageReferences` (нотатки кампанії в `_campaign.json`) та `updateCampaignEntityImageReferences` (нотатки в `characters/*/info.json`, `npc/*/info.json`, `locations/*/info.json`) зараз викликають `replaceExactImageUrl`, яка перевіряє лише кореневий `target.imageUrl`! Їх необхідно розширити на `notes[]`.
2. **AI-патчі (`server/aiPatchService.js`):**
   - `buildObjectNote`, `normalizeNotes` та `normalizeNotesPreservingExisting` зараз зберігають тільки `{ id, title, text, collapsed }` і відкидають нотатку, якщо порожні `title` і `text`. Потрібно зберігати `images` і не губити нотатки, що містять лише зображення.
3. **Перевірки порожності нотатки на фронтенді:**
   - `src/shared/lib/noteUtils.js` (`isNoteEmpty`, `getNoteListPreview`, `sanitizeNotesForSave`)
   - `src/features/notes/model.ts` (`getNoteCardPresentation`)
   - `src/pages/campaign/model/campaignPagePresentation.ts` (`hasCampaignNoteContent`, `normalizeCampaignCardNotes`)
   - `src/widgets/campaign-entity-card/model/campaignEntityCard.ts` (`hasCampaignCardNoteData`)
   - `src/pages/campaign/ui/components/CampaignOverview.tsx` (`previewNotes`)
   - `hasSessionNoteContent` на сторінці сесії (`src/pages/session/`).

## 3. Кроки виконання (Варіант A)

### Крок 1. Модель даних і утиліти нотаток
1. Оновити типи нотаток полем `images?: string[]`:
   - `SharedNote` у `src/shared/lib/index.d.ts`
   - `NoteCardNote` у `src/features/notes/model.ts`
   - `CardNote` у `src/entities/campaign/model/cardNoteModel.ts`
   - нормалізацію в `src/pages/campaign/model/campaignPagePresentation.ts` (`normalizeCampaignCardNotes`)
2. Оновити `src/shared/lib/noteUtils.js`:
   - `isNoteEmpty(note, simplifiedMode)` — вважати нотатку непорожньою, якщо в `note.images` є хоча б один непорожній URL;
   - `getNoteListPreview(note)` — якщо `title` і `text` порожні, але є `images`, повертати лаконічний фолбек-підпис (наприклад, кількість зображень або `"Image"`);
   - `sanitizeNotesForSave(notes)` — нормалізувати `images` (фільтрувати порожні значення; за порожнього списку не додавати зайве поле або зберігати узгоджено зі схемою).
3. Оновити предикати наявності вмісту нотаток:
   - `getNoteCardPresentation` (`src/features/notes/model.ts`) — `canCollapse` має враховувати наявність зображень;
   - `hasCampaignNoteContent` (`src/pages/campaign/model/campaignPagePresentation.ts`);
   - `hasCampaignCardNoteData` (`src/widgets/campaign-entity-card/model/campaignEntityCard.ts`);
   - `hasSessionNoteContent` (`src/pages/session/`).

### Крок 2. Конфігурація таргета зображень
1. У `src/features/images/model/imageAssetField.ts` додати `"note"` до `ImageAssetTarget` і запис `note: { category: "notes", subcategory: "" }` до `TARGET_PRESETS`.

### Крок 3. UI компонента `NoteCard` і медіа-контролів
1. Розширити `NoteCardProps` у `src/features/notes/ui/noteCardComposition.ts` опційним колбеком `onImagesChange?: (noteId: NoteId, images: string[]) => void`.
2. У `src/features/notes/ui/NoteCardParts.tsx` та `src/features/notes/ui/NoteCard.tsx`:
   - У `NoteCardHeader` (класичний режим) і `NoteCardSimplified` (`NoteCard__simpleActions` у спрощеному режимі) додати кнопку додавання зображення (іконка `"image"`), видиму коли передано `onImagesChange` (і не блокуючу клік згортання/розгортання — через `event.stopPropagation()`).
   - Додати UI вибору/завантаження зображення для нотатки: або через компактну модалку з `ImageDropzone` (`initialCategory="notes"`, `campaignSlug`, і `defaultImageName={note.title?.trim() || undefined}` при інтеграції з Планом 3), або через прямий вибір/завантаження + прев'ю-модалку.
   - У `NoteCardBody` додати рендер списку прикріплених зображень:
     - мініатюри з кліком для збільшеного перегляду (`Modal`), кнопкою видалення конкретного зображення (якщо є `onImagesChange`), та індикатором відсутнього файлу (`onError`);
     - зберегти можливість додавати кілька зображень до однієї нотатки та видаляти непотрібні.
3. Додати стилі в `src/assets/components/NoteCard.css` (адаптивна сітка мініатюр, сумісність зі світлою/темною темою, `NoteCard__simpleActions`, мобільний вигляд).

### Крок 4. Підключення у всіх контейнерах нотаток
Підключити `onImagesChange` у всіх місцях редагування нотаток:
1. Нотатки кампанії: `src/pages/campaign/model/useCampaignView.ts` (`handleNoteImagesChange` через `upsertNoteById`) + `src/pages/campaign/ui/components/CampaignNotesSection.tsx` + `src/pages/campaign/ui/components/CampaignGraphNoteModal.tsx`.
2. Нотатки сесії: `src/pages/session/ui/SessionPage.tsx` (`view.handleNoteImagesChange` через `useSessionEditing` / `sessionMutations.ts`).
3. Нотатки сцен: `src/pages/session/ui/components/SessionSceneItem.tsx` (`onSceneNoteImagesChange`).
4. Нотатки сутностей (персонажі, NPC, локації/фракції): `src/widgets/campaign-entity-card/ui/CampaignEntityCardNotes.tsx` (`model.withUpdatedNote(noteId, { images })`).
5. Read-only / оглядові місця:
   - `src/widgets/ai-response-modal/ui/AiResponseModal.tsx` — не передавати `onImagesChange` (або відображати лише перегляд зображень без редагування).
   - `src/pages/campaign/ui/components/CampaignOverview.tsx` — враховувати `note.images?.length` у `previewNotes` і показувати компактну мініатюру/позначку за наявності зображень.

### Крок 5. Бекенд: посилання на зображення, AI-патчі, документація і переклади
1. У `server/storage.js`:
   - Оновити `updateCampaignMetadataImageReferences` та `updateCampaignEntityImageReferences`, щоб при перейменуванні або переміщенні зображень (або при перенесенні кампанії/оновленні шляхів) оновлювались не лише `target.imageUrl`, а й URL у `notes[].images` (через `replaceSerializedImageUrls` або спеціальну функцію оновлення нотаток із перевіркою змін).
   - Перевірити `replaceImageSlugReferences` при перенесенні/копіюванні кампаній чи сутностей, щоб вона також покривала `notes[].images`.
2. У `server/aiPatchService.js`:
   - Оновити `normalizeNote` / `buildObjectNote` / `normalizeNotes` / `normalizeNotesPreservingExisting`, щоб не втрачати `images` існуючих нотаток при застосуванні AI-відповіді та не фільтрувати нотатки, які містять лише зображення.
3. Оновити `DATA_STRUCTURES.md` (опис форми нотатки `{ id, title, text, collapsed, images? }`).
4. Додати необхідні рядки локалізації (UK/EN) до `src/langs/`.

### Крок 6. Тестування
У `tests/run-tests.mjs` додати тести на:
- `isNoteEmpty`, `getNoteListPreview`, `sanitizeNotesForSave` із полем `images`;
- `getImageAssetPreset("note", slug)` (`notes`);
- оновлення посилань у `notes[].images` при перейменуванні/переміщенні зображення в галереї (для кампанії, сутності та сесії);
- збереження `images` у нотатках при проходженні через `aiPatchService`.

## 4. Верифікація

1. Запустити `npm run typecheck`, `npm run lint`, `npm run check:architecture`, `npm test`.
2. Перевірити вручну у браузері:
   - додавання зображення (нове завантаження + вибір з галереї) до нотатки кампанії, сесії, сцени, персонажа, NPC, локації та в модалці графу;
   - перегляд повного зображення по кліку та видалення окремого зображення;
   - спрощений режим нотаток (`simplifiedNotes`);
   - збереження нотатки, що містить лише зображення без тексту/заголовка;
   - перейменування та переміщення файлу в галереї й перевірка, що зображення в нотатці продовжує відкриватися.
