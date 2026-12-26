# Изображения для экрана загрузки Башни

Документ описывает 4 вертикальные иллюстрации для экрана загрузки забега в Башню. Картинки подставляются вместо аватара игрока в карточке загрузки: для простого, среднего, сложного и бесконечного режимов.

## Общие требования

- **Куда сохранять:** `public/img/tower/loading/webp/<FileName>.webp`
- **Имена файлов:** английские, в PascalCase: `TowerLoadingEasy.webp`, `TowerLoadingMedium.webp`, `TowerLoadingHard.webp`, `TowerLoadingEndless.webp`
- **Формат:** WebP, качество ~85
- **Рекомендуемый размер:** 1152×1536 (вертикальный, 3:4) — пропорции карточки загрузки
- **Композиция под карточку:**
  - главный герой и ключевые детали — по центру и в верхних 2/3 кадра;
  - нижние ~20% кадра оставить тёмными и спокойными: снизу карточку перекрывает плашка с ником, уровнем и тегом «вы»;
  - края карточки обрезаются скошенным `clip-path`, поэтому важные объекты не размещать у самых углов;
  - поверх картинки идёт лёгкий HUD-эффект со сканлиниями и затемнением — избегать мелких деталей, которые потеряются.
- **Общий стиль:** тёмное фэнтези, грязноватая рисованная иллюстрация в духе комикса и туши, как у портретов ботов, реликвий и товаров магазина: жирные чёрные контуры, сухая кисть, приглушённые землистые и каменные цвета и доминирующий цветовой тон режима.
- **Сеттинг игры:** древняя башня-арена в мире After-chess — каменные ступени, готические арки, гигантские шахматные фигуры, клетчатая доска, пепел, угли, факелы, старый камень и тёмный обсидиан.
- **Герой:** безымянный чемпион в духе шахматной фигуры (без узнаваемого лица — шлем, капюшон, тень или силуэт), чтобы картинка подходила любому игроку вместо аватара.
- **Без текста:** никаких букв, цифр, надписей, логотипов и водяных знаков; руны — только абстрактные.

**Цветовой код режимов (обязателен к соблюдению, цвет — по сложности):**

| Режим | Сложность | Доминирующий цвет | HEX | Что окрашено |
|---|---|---|---|---|
| `fixed10` | Простой | Изумрудно-зелёный | `#7de09a` | Туман, камень, отблески, свет и тени — всё в зелёной гамме |
| `fixed15` | Средний | Золотисто-жёлтый | `#f6c66a` | Тёплый золотой свет, охра, латунь, золотая дымка |
| `fixed20` | Сложный | Багряно-красный | `#ff7a6b` | Красное зарево, тлеющие угли, кроваво-красные блики |
| `endless` | Бесконечный | Янтарно-оранжевый | `#ffb45e` | Оранжевый закат, янтарные искры, фиолетово-синие тени |

В каждом промпте цвет задан не как маленький акцент, а как **основная цветовая схема всего кадра**: фон, дымка, освещение, блики на металле и камне, тени и свет должны читаться в цвете режима. Не делать картинки одинаковыми по цветокору.

**Общий negative prompt (добавлять к каждому промпту):**
```text
no text, no letters, no numbers, no watermark, no signature, no logo, no UI, no card border, no frame, no modern objects, no cartoon clipart, no flat vector art, no low-poly 3D, no photorealism, no anime, no rainbow palette, no clashing neon colors, no monochrome gray image, no uniform dark uncolored palette, no bright flat lighting
```

---

## 1. Простой режим — 10 этажей

- **Режим:** `fixed10` · Простой · 10 этажей
- **Цветовой код:** доминирующий изумрудно-зелёный `#7de09a`, мятные блики `#b6f0c8`, тёмные хвойно-зелёные тени `#12261d`
- **Файл:** `public/img/tower/loading/webp/TowerLoadingEasy.webp`
- **Настроение:** первый порог Башни, проба базового отряда; спокойно, но с лёгкой тревогой.

**Prompt (EN):**
```text
Vertical 3:4 dark fantasy portrait illustration for the loading card of a chess-themed tower arena game. COLOR PALETTE — DOMINANT EMERALD GREEN: a strong green color grade covers the entire image; the air, stone, shadows, reflections and light are all tinted in emerald and mint green (#7de09a, #b6f0c8) over deep pine-green darks (#12261d), with only small neutral ivory highlights. A nameless novice champion in a worn green-tinted hooded cloak and simple leather-and-iron armor with a round shield stands at the foot of a broad worn stone staircase at the entrance of an ancient tower, seen from a slightly low angle, body turned three-quarters, face hidden in the shadow of the hood. Behind the champion a checkered stone floor (dark green and pale mint squares) leads to a modest iron-bound gate; a single looming iron-crowned guardian silhouette waits far up the stairs beneath a lone gothic arch. Emerald ghostfire braziers burn along the stair walls, flooding the staircase, arches and armor with lush green radiance; green mist drifts across the floor and pale green embers float in the cool air. The mood is calm but watchful, the first threshold of a long climb. Gritty hand-inked dark fantasy comic style, bold black ink outlines, dry-brush painted textures, muted earthy stone under a clear emerald-green color wash. Dramatic green spotlight on the central champion, deep green vignette, bottom 20% of the image dark and uncluttered for a UI name plate, centered composition, no text, no letters, no numbers, no watermark
```

---

## 2. Средний режим — 15 этажей

- **Режим:** `fixed15` · Средний · 15 этажей
- **Цветовой код:** доминирующее золото `#f6c66a`, жёлто-охристые блики `#ffe2a1`, тёплые коричнево-золотые тени `#2e2110`
- **Файл:** `public/img/tower/loading/webp/TowerLoadingMedium.webp`
- **Настроение:** прокачанный отряд, реликвии и экономика; два босса впереди.

**Prompt (EN):**
```text
Vertical 3:4 dark fantasy portrait illustration for the loading card of a chess-themed tower arena game. COLOR PALETTE — DOMINANT GOLDEN YELLOW: a strong warm golden color grade covers the entire image; the air, stone, shadows, reflections and light are all bathed in honey-gold, ochre and antique brass (#f6c66a, #ffe2a1) over warm brown-gold darks (#2e2110), with only small pale ivory highlights. A seasoned nameless champion in battered dark-steel plate armor and a tattered golden-trimmed tabard stands on a middle landing of an ancient tower, holding a softly glowing golden relic shard in one gauntleted hand; a closed visor helmet hides the face. Behind the champion a checkered golden-lit stone floor and a heavy carved balustrade lead to two tall gothic arches, and inside each arch looms the silhouette of a different tower boss — a crowned chess rook knight and a mantled queen-like guardian. Golden braziers, floating gold coins, old scrolls and relic fragments on a small stone altar suggest a strong economy; thick golden dust and amber haze fill the warm air. The mood is tense but confident, a balanced trial between two treasures and two threats. Gritty hand-inked dark fantasy comic style, bold black ink outlines, dry-brush painted textures, muted stone and dark leather warmed by a clear golden-yellow color wash. Dramatic golden spotlight on the central champion, deep golden-brown vignette, bottom 20% of the image dark and uncluttered for a UI name plate, centered composition, no text, no letters, no numbers, no watermark
```

---

## 3. Сложный режим — 20 этажей

- **Режим:** `fixed20` · Сложный · 20 этажей
- **Цветовой код:** доминирующий багрово-красный `#ff7a6b`, оранжево-красные угли `#ffb08a`, тёмные винно-красные тени `#2b0d12`
- **Файл:** `public/img/tower/loading/webp/TowerLoadingHard.webp`
- **Настроение:** поздняя стадия, усиленные боссы; испытание для прокачанной башни.

**Prompt (EN):**
```text
Vertical 3:4 dark fantasy portrait illustration for the loading card of a chess-themed tower arena game. COLOR PALETTE — DOMINANT CRIMSON RED: a strong aggressive red color grade covers the entire image; the air, smoke, stone, armor reflections and light are all drenched in crimson, blood-red and ember-orange (#ff7a6b, #ffb08a) over deep wine-red and blackened maroon shadows (#2b0d12), with only small pale ash highlights. A battle-scarred nameless champion in heavy blackened plate armor with one cracked pauldron and a torn crimson cloak stands on a shattered checkered stone board, gripping a chipped broadsword, face hidden behind a dented closed helm. Towering above and behind the champion on the broken upper dais stands a colossal crowned chess-king boss carved from black obsidian and old bone, its hollow eyes burning with ember-red light, with the faint silhouette of a second armored queen boss behind it in the red smoke. Sparks, burning crimson coals, red lightning-like cracks split the stone floor; giant chess pieces lie broken at the edges and the tower summit disappears into a blood-red ash storm. The mood is brutal and high-stakes, the final gauntlet of the route. Gritty hand-inked dark fantasy comic style, bold black ink outlines, dry-brush painted textures, scorched charcoal and iron covered by a clear crimson-red color wash. Dramatic red-orange spotlight and strong silhouette contrast on the central champion, deep red vignette, bottom 20% of the image dark and uncluttered for a UI name plate, centered composition, no text, no letters, no numbers, no watermark
```

---

## 4. Бесконечный режим

- **Режим:** `endless` · Бесконечный забег
- **Цветовой код:** доминирующий янтарно-оранжевый `#ffb45e`, золотисто-оранжевые искры `#ffd28a`, холодные фиолетово-синие тени `#1e1538`
- **Файл:** `public/img/tower/loading/webp/TowerLoadingEndless.webp`
- **Настроение:** бесконечное восхождение без вершины, рекорды и неизвестность.

**Prompt (EN):**
```text
Vertical 3:4 dark fantasy portrait illustration for the loading card of a chess-themed tower arena game. COLOR PALETTE — DOMINANT AMBER ORANGE: a strong sunset-orange color grade covers the entire image; the glowing sky, distant arches, drifting sparks, rim light and haze are all saturated in fiery amber and tangerine orange (#ffb45e, #ffd28a), contrasted against cool deep violet-indigo shadows (#1e1538) in the stone and cloak folds, with only small pale warm highlights. A lone nameless wanderer in a long travel-worn cloak and dark armor pauses on an endless spiral staircase that coils upward around the inside of a vast ancient tower, one hand on the stone balustrade, face lost in shadow under the hood. The stairway twists away into the blazing orange-lit distance in a never-ending loop of gothic arches, floating stone landings and repeating giant chess-piece silhouettes that grow smaller and smaller toward the top, with no summit visible; the highest floors dissolve into a starry ember-filled orange and violet void. Orange light from distant glowing braziers and drifting sparks catches the edges of the stairs and the wanderer's cloak, while violet shadows keep the depth cool, with faint afterimages of the same stair echoing into the dark. The mood is solitary, hypnotic and limitless, a climb without end. Gritty hand-inked dark fantasy comic style, bold black ink outlines, dry-brush painted textures, deep stone and violet shadow washed over by a clear amber-orange color glow. Dramatic warm spotlight on the central wanderer, deep orange-violet vignette, bottom 20% of the image dark and uncluttered for a UI name plate, centered composition, no text, no letters, no numbers, no watermark
```

---

## Примечания по подключению

Когда изображения будут сгенерированы и положены в `public/img/tower/loading/webp/`, их можно подключить к экрану загрузки Башни в `src/client/main.ts` (в `loadCardMarkup` / `renderMatchRoster`) по `room.tower.mode` с фолбэком на текущий аватар игрока, если файл недоступен.
