# План 1: Виправлення втрати фокуса при створенні нової нотатки

## 1. Мета

Усунути втрату фокуса та позиції курсора у полях заголовка й тексту нотатки (`EditableField` / Lexical) під час введення першого символу в нову (віртуальну) нотатку.

## 2. Аналіз кореневої причини

1. У `src/shared/lib/noteUtils.js` функція `getNotesForRender()` додає наприкінці списку віртуальну порожню нотатку з ідентифікатором `id: "__virtual_note__:<lastId>"`.
2. Після першої зміни тексту або заголовка `upsertNoteById()` перетворює віртуальну нотатку на реальну з новим числовим `id` і зберігає попередній віртуальний ідентифікатор у `_renderKey: noteId`.
3. Для стабільного React-ключа вже існує утиліта `getNoteRenderKey(note, fallback)` (`src/shared/lib/noteUtils.js`), яка повертає `note._renderKey ?? note.id ?? fallback`.
   - Лівий список нотаток (`DraggableList` через `getAiIgnoredNoteListProps` у `src/features/notes/ui/aiIgnoredNoteListProps.tsx`) уже використовує `getNoteRenderKey(note, index)`.
   - Хук `useHashItemSelection` (`src/shared/ui/useHashItemSelection.ts`) уже підтримує `matchesPreviousKey` по `_renderKey`.
4. **Причина бага:** усі 4 праві панелі рендерингу карток нотаток використовують `key={String(note.id)}` замість `getNoteRenderKey(note, index)`:
   - `src/pages/campaign/ui/components/CampaignNotesSection.tsx` (нотатки кампанії)
   - `src/pages/session/ui/components/SessionNotesSection.tsx` (нотатки сесії)
   - `src/pages/session/ui/components/SceneNotes.tsx` (нотатки сцен — як у режимі стрічки `showAll`, так і в режимі однієї нотатки)
   - `src/widgets/campaign-entity-card/ui/CampaignEntityCardNotes.tsx` (нотатки персонажів, NPC та локацій/фракцій)
5. Коли на першому символі `note.id` змінюється з `"__virtual_note__:..."` на числовий `id`, React демонтує компонент `NoteCard` разом із екземпляром Lexical (`EditableField`) і монтує новий, що призводить до втрати фокуса.

## 3. Кроки виконання

### Крок 1. Перевести всі рендери карток нотаток на `getNoteRenderKey`
Імпортувати `getNoteRenderKey` із `shared/lib/index.js` та замінити `key={String(note.id)}` на `key={String(getNoteRenderKey(note, index))}` у:
- `src/pages/campaign/ui/components/CampaignNotesSection.tsx`
- `src/pages/session/ui/components/SessionNotesSection.tsx`
- `src/pages/session/ui/components/SceneNotes.tsx`
- `src/widgets/campaign-entity-card/ui/CampaignEntityCardNotes.tsx`

### Крок 2. Перевірити збереження `_renderKey` у стані та очищення при збереженні
1. Перевірити, що локальні оновлення стану зберігають `_renderKey` до моменту перезавантаження з диска:
   - `src/pages/campaign/model/useCampaignView.ts` (`handleNoteTitleChange`, `handleNoteChange`)
   - `src/pages/campaign/model/campaignPagePresentation.ts` (`normalizeCampaignCardNotes`, `normalizeCampaignCardNote`)
   - `src/features/session-editor/model/sessionMutations.ts` (`updateSessionNote`, `updateSceneNote`)
   - `src/entities/campaign/model/cardNoteModel.ts` (`withUpdatedNote`)
2. Перевірити, що `sanitizeNotesForSave()` (`src/shared/lib/noteUtils.js`) продовжує видаляти `_isVirtual` і `_renderKey` перед відправкою даних на бекенд (див. `DATA_STRUCTURES.md`).
3. Перевірити сценарій у режимі однієї нотатки (`showAll = false`) у `SceneNotes` та `CampaignEntityCardNotes`: при вводі в обрану віртуальну нотатку `useHashItemSelection` оновлює `selectedKey` через `matchesPreviousKey`, при цьому React `key` обгортки через `getNoteRenderKey(note, index)` не змінюється.

### Крок 3. Регресійні тести
У `tests/run-tests.mjs` додати перевірки:
- стабільність `getNoteRenderKey(note, index)` під час переходу віртуальної нотатки в реальну через `upsertNoteById()` та очищення `_renderKey`/`_isVirtual` у `sanitizeNotesForSave()`;
- наявність `getNoteRenderKey` (і відсутність `key={String(note.id)}`) у всіх 4 компонентах рендерингу нотаток.

## 4. Верифікація

1. Запустити `npm run typecheck`, `npm run lint`, `npm test`.
2. Перевірити вручну у браузері (у звичайному та спрощеному режимі нотаток):
   - створення нової нотатки через заголовок і через текст у нотатках кампанії;
   - створення нової нотатки сесії;
   - створення нотатки сцени (у режимі «Усі нотатки» та «Одна нотатка»);
   - створення нотатки персонажа, NPC та локації/фракції (як на сторінці кампанії/сесії, так і в модалці сутності);
   - переконатися, що після введення першого символу і після спрацювання debounced-збереження курсор і фокус не зникають.
