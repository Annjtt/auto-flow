Ниже готовый Markdown-файл для сохранения. В нём только 8 улучшений башни из магазина (`category: 'tower'`), с русскими описаниями, английскими именами файлов и готовыми промптами на английском.

```markdown
# Изображения для улучшений башни (магазин)

## Общие требования

- **Куда сохранять:** `public/img/tower/webp/<FileName>.webp`
- **Имена файлов:** английские, в PascalCase (как у ботов: `Ugolyok.webp`, `Mira.webp` и т. д.)
- **Формат:** WebP, качество ~85
- **Рекомендуемый размер:** 1536×1024 (горизонтальный, 3:2) — подходит под карточку магазина
- **Композиция:** один главный предмет по центру, важные детали в центральной части кадра (по краям будет обрезка)
- **Общий стиль:** тёмное фэнтези, грязноватая рисованная иллюстрация в духе комикса/туши, как у портретов ботов: жирные чёрные контуры, сухая кисть, приглушённые землистые цвета и один яркий акцентный свет
- **Без текста:** никаких букв, цифр, надписей и водяных знаков; руны — только абстрактные символы

**Общий negative prompt (добавлять к каждому промпту):**
```text
no text, no letters, no numbers, no watermark, no signature, no UI, no card border, no frame, no modern objects, no cartoon clipart, no flat vector art, no low-poly 3D, no oversaturated colors
```

---

## 1. Запасное сердце

- **ID:** `tu_heart`
- **Файл:** `public/img/tower/webp/SpareHeart.webp`
- **Цена:** 120 пепла
- **Макс. уровень:** 2
- **Эффект:** +1 сердце на старте за уровень
- **Цветовой акцент:** `#ff7a8c` (розово-красный)
- **Описание (RU):** Древняя реликвия-сердце из камня в железных оковах. Символ дополнительной жизни в забеге.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of an ancient spare heart relic: a chipped carved stone heart wrapped in dark riveted iron bands and worn leather straps, with a glowing rose-crimson crystal core pulsing inside a cracked opening, faint pink-red rim light, tiny glowing embers floating around it, resting on a cracked stone pedestal, smoky charcoal background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with rose-red accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no watermark
```

---

## 2. Казна башни

- **ID:** `tu_gold`
- **Файл:** `public/img/tower/webp/TowerTreasury.webp`
- **Цена:** 70 пепла
- **Макс. уровень:** 3
- **Эффект:** +4 стартового золота за уровень
- **Цветовой акцент:** `#f6dfa4` (тёплое золото)
- **Описание (RU):** Старый сундук, доверху набитый золотом. Даёт больше стартового золота, чтобы быстрее собрать первый отряд.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of a tower treasury: an ornate iron-bound wooden treasure chest with its lid slightly open, overflowing with old gold coins, warm golden light spilling out, a few coins floating in the air, subtle golden dust and sparks, dark ancient tower stone background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with warm gold accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no watermark
```

---

## 3. Песочные часы

- **ID:** `tu_prep`
- **Файл:** `public/img/tower/webp/Hourglass.webp`
- **Цена:** 50 пепла
- **Макс. уровень:** 3
- **Эффект:** +5 секунд подготовки за уровень
- **Цветовой акцент:** `#8fb7ff` (холодный голубой)
- **Описание (RU):** Старинные часы в чёрной кованой оправе с голубым песком. Дают больше времени на расстановку перед боем.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of an ancient magic hourglass with a black wrought-iron frame and pale blue glowing sand flowing inside, slightly cracked glass, hovering just above a dark stone surface, wisps of cold blue mist and tiny temporal sparks around it, icy blue accent glow, smoky charcoal background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with cold blue rim light, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no watermark
```

---

## 4. Ростовщик

- **ID:** `tu_income`
- **Файл:** `public/img/tower/webp/Moneylender.webp`
- **Цена:** 80 пепла
- **Макс. уровень:** 3
- **Эффект:** +2 золота после каждого пройденного этажа за уровень
- **Цветовой акцент:** `#e3b964` (бронза/старое золото)
- **Описание (RU):** Бронзовые весы с золотыми монетами, шестигранной печатью и старой учётной книгой. Приносит доход с каждого этажа.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of an old moneylender's still life: an antique brass balance scale weighing heavy gold coins, a bronze hexagonal medallion and a worn leather-bound ledger resting beside stacked coins, warm brass-gold glow, a few floating golden coin sparks, dark wooden table with dusty stone background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with bronze-gold accent glow, dramatic spotlight, centered hero objects, landscape 3:2, no characters, no text, no letters, no watermark
```

---

## 5. Древний том

- **ID:** `tu_xp`
- **Файл:** `public/img/tower/webp/AncientTome.webp`
- **Цена:** 75 пепла
- **Макс. уровень:** 3
- **Эффект:** +2 опыта отряда после каждого пройденного этажа за уровень
- **Цветовой акцент:** `#93a1b3` (серо-синий/сланцевый)
- **Описание (RU):** Толстый фолиант в потёртой коже с металлическими уголками. Со страниц поднимаются светящиеся руны, дающие опыт отряду.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of an ancient tome: a thick leather-bound grimoire with tarnished metal corners and an engraved spine, half open with ghostly silver-blue abstract rune symbols and glowing pages rising out, dust motes drifting in cold moonlight, dark stone library background, slate-blue accent glow, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette, dramatic spotlight, centered hero object, landscape 3:2, no characters, no readable text, no letters, no watermark
```

---

## 6. Каменная кровь

- **ID:** `tu_hp`
- **Файл:** `public/img/tower/webp/StoneBlood.webp`
- **Цена:** 85 пепла
- **Макс. уровень:** 5
- **Эффект:** +8% здоровья всем бойцам за уровень на весь забег
- **Цветовой акцент:** `#7fda9c` (изумрудно-зелёный)
- **Описание (RU):** Расколотый каменный идол-сердце, из трещин которого сочится светящаяся зелёная кровь. Укрепляет здоровье всех бойцов отряда.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of stone blood: a heavy cracked stone heart-shaped idol split open, glowing emerald-green liquid like magical lifeblood seeping through the fissures with a few floating droplets, moss and rough carved protective runes on the stone surface, sturdy earthy aura, dark cave background with faint green mist, emerald accent glow, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette, dramatic spotlight, centered hero object, landscape 3:2, no characters, no readable text, no letters, no watermark
```

---

## 7. Кузня ярости

- **ID:** `tu_atk`
- **Файл:** `public/img/tower/webp/RageForge.webp`
- **Цена:** 85 пепла
- **Макс. уровень:** 5
- **Эффект:** +8% атаки всем бойцам за уровень на весь забег
- **Цветовой акцент:** `#f0a35e` (огненно-оранжевый)
- **Описание (RU):** Раскалённый клинок на наковальне в вихре искр и пламени. Увеличивает атаку всех бойцов отряда.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of a rage forge: a heavy blacksmith's anvil with a fiery orange-hot sword blade being forged on it, crossed swords rising behind the anvil, bright forge coals, flying sparks and flame tongues, glowing orange metal, dark smoky smithy background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with fiery orange accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no watermark
```

---

## 8. Руны стали

- **ID:** `tu_armor`
- **Файл:** `public/img/tower/webp/SteelRunes.webp`
- **Цена:** 95 пепла
- **Макс. уровень:** 3
- **Эффект:** +4 брони всем бойцам за уровень на весь забег
- **Цветовой акцент:** `#b0c4de` (стальной серо-голубой)
- **Описание (RU):** Тяжёлый стальной щит с заклёпками и светящимися ледяными рунами. Повышает броню всех бойцов отряда.

**Prompt (EN):**
```text
Dark fantasy game shop illustration of steel runes: a battle-worn heavy steel shield with riveted edges and carved glowing ice-blue runes across the metal, cold metallic sheen, small abstract rune glyphs floating around it, light frost mist and metal dust, dark stone background, steel-blue accent glow, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette, dramatic spotlight, centered hero object, landscape 3:2, no characters, no readable text, no letters, no watermark
```

---

## Сводная таблица

| # | Предмет | ID | Файл | Цвет |
|---|---------|----|------|------|
| 1 | Запасное сердце | `tu_heart` | `SpareHeart.webp` | `#ff7a8c` |
| 2 | Казна башни | `tu_gold` | `TowerTreasury.webp` | `#f6dfa4` |
| 3 | Песочные часы | `tu_prep` | `Hourglass.webp` | `#8fb7ff` |
| 4 | Ростовщик | `tu_income` | `Moneylender.webp` | `#e3b964` |
| 5 | Древний том | `tu_xp` | `AncientTome.webp` | `#93a1b3` |
| 6 | Каменная кровь | `tu_hp` | `StoneBlood.webp` | `#7fda9c` |
| 7 | Кузня ярости | `tu_atk` | `RageForge.webp` | `#f0a35e` |
| 8 | Руны стали | `tu_armor` | `SteelRunes.webp` | `#b0c4de` |
```

Когда сгенерируешь и положишь файлы в `public/img/tower/webp/`, скажи — подключу их к карточкам улучшений в магазине и инвентаре с фолбэком на текущие символы.