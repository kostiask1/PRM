# План 3: Автоматична підстановка назви сутності у назву зображення

## 1. Мета

При завантаженні нового зображення до картки сутності (персонаж, NPC, локація/фракція) автоматично підставляти назву цієї сутності в поле назви зображення («Image name») замість імені вихідного файлу, залишаючи користувачеві можливість змінити назву перед завантаженням.

## 2. Аналіз поточного потоку завантаження

1. Картки сутностей передають параметри зображення у `ImageAssetField`:
   - `src/widgets/campaign-entity-card/ui/CharacterCard.tsx` (використовується для PC і NPC — у кампанії, сесії та модалці сутності);
   - `src/widgets/campaign-entity-card/ui/LocationCard.tsx` (використовується для локацій/фракцій — у кампанії, сесії та модалці сутності).
2. Ланцюжок передачі пропів:
   `CharacterCard` / `LocationCard` → `ImageAssetField` (`src/features/images/ui/ImageAssetField.tsx`) → `ImageAssetFieldView` (`src/features/images/ui/ImageAssetFieldView.tsx`) → `ImageDropzone` (`src/features/images/ui/ImageDropzone.tsx`).
3. У `ImageDropzone.tsx` при виборі файлу або drag-and-drop встановлюється `pendingFile`, і `useEffect` ініціалізує `pendingFileBaseName`:
   ```ts
   setPendingFileBaseName(
     pendingFile ? splitImageFileName(pendingFile.name).baseName : "",
   );
   ```
4. При підтвердженні завантаження `getImageUploadFileName(pendingFile.name, pendingFileBaseName)` (`src/features/images/model/imageUpload.ts`) додає розширення вихідного файлу. На бекенді `fileImageRepository.js` (`resolveUploadFileName`) автоматично санітизує назву через `storage.sanitizeName(...)` і додає суфікс `-2`, `-3`, … при колізіях імен.
5. **Критичний нюанс:** не можна використовувати `model.displayName` для персонажа (бо для безіменного повертає `"New character"`) або локалізований рядок `"New location/faction"`. Натомість у `src/widgets/campaign-entity-card/model/campaignEntityCard.ts` уже існують чисті функції:
   - `getCharacterDisplayName(character)` — повертає `"firstName lastName"` або fallback `name` / `title`, або `""`;
   - `getLocationDisplayName(location)` — повертає `name` / `title` або `""`.
   Якщо сутність ще не має назви (порожній рядок), поле має заповнюватися оригінальним ім'ям файлу.

## 3. Кроки виконання

### Крок 1. Логіка визначення початкового імені файлу
У `src/features/images/model/imageUpload.ts` додати чисту функцію:
```ts
export function resolveInitialImageBaseName(
	originalName: string,
	defaultImageName?: string | null,
): string
```
- Якщо `String(defaultImageName || "").trim()` непорожній — повертати обрізане значення (`trim()`).
- Інакше — повертати `splitImageFileName(originalName).baseName`.

### Крок 2. Прокинути проп `defaultImageName` через `features/images`
1. `src/features/images/ui/ImageDropzone.tsx`:
   - Додати `defaultImageName?: string | null` до `ImageDropzoneProps`.
   - В ефекті ініціалізації `pendingFileBaseName` (який залежить від `pendingFile`, щоб не перезаписувати ручні правки користувача в інпуті) підставляти `resolveInitialImageBaseName(pendingFile.name, defaultImageName)`.
   - За бажанням: читати актуальне значення `defaultImageName` через ref або оновлювати лише при зміні `pendingFile` із `null` на `File` / зміні файлу, щоб синхронізація назви сутності не затирала вже відредаговане ім'я файлу в модалці.
2. `src/features/images/ui/ImageAssetField.tsx` та `src/features/images/ui/ImageAssetFieldView.tsx`:
   - Додати `defaultImageName?: string | null` до `ImageAssetFieldProps` та `ImageAssetFieldViewProps`.
   - Передати `defaultImageName` у `ImageAssetEmptyContent` → `ImageDropzone`.
3. Оновити публічні типи у `src/features/images/index.d.ts`, якщо пропси там реекспортуються.

### Крок 3. Передати назву сутності з карток
1. У `src/widgets/campaign-entity-card/ui/CharacterCard.tsx` передати в `ImageAssetField`:
   - `defaultImageName={getCharacterDisplayName(character)}`
2. У `src/widgets/campaign-entity-card/ui/LocationCard.tsx` передати в `ImageAssetField`:
   - `defaultImageName={getLocationDisplayName(location)}`
3. *(Опційно, для узгодженості в межах тієї ж механіки)* У `src/widgets/monster-stat-block/ui/MonsterStatBlockSections.tsx` передати `defaultImageName={monster.name}` у `ImageDropzone` токена.

### Крок 4. Регресійні тести
У `tests/run-tests.mjs` додати тести для `resolveInitialImageBaseName` та `getImageUploadFileName`:
- персонаж із `firstName` та `lastName` (підставляється повне ім'я, розширення зберігається);
- сутність із кирилицею / пробілами в назві;
- порожня назва сутності або пробіли (`""`, `"   "`, `null`, `undefined`) → fallback до `splitImageFileName(originalName).baseName`.

## 4. Верифікація

1. Запустити `npm run typecheck`, `npm run lint`, `npm test`.
2. Перевірити вручну в браузері:
   - завантаження фото в картку персонажа (PC), NPC та локації/фракції (як на сторінці кампанії, так і на сторінці сесії та в модалці сутності) — у полі «Назва зображення» одразу підставлена назва сутності;
   - завантаження фото в нову/безіменну сутність — підставляється ім'я вибраного файлу;
   - ручне редагування підставленої назви перед натисканням «Завантажити» працює коректно;
   - повторне завантаження файлу з тією ж назвою коректно створює унікальне ім'я на сервері (`-2`, …).
