# Изображения для реликвий башни

Документ описывает 12 реликвий, которые игрок выбирает после пройденных этажей башни (улучшения забега). Для каждой реликвии указаны русское описание, эффект, цветовой акцент, имя файла и готовый промпт на английском.

## Общие требования

- **Куда сохранять:** `public/img/tower/relics/webp/<FileName>.webp`
- **URL для клиента:** `/img/tower/relics/webp/<FileName>.webp`
- **Имена файлов:** английские, в PascalCase, без пробелов и префиксов (например, `IronOath.webp`)
- **Формат:** WebP, качество ~85
- **Рекомендуемый размер:** 1536×1024 (горизонтальный, 3:2) — как у изображений магазина башни
- **Композиция:** один главный предмет по центру; важные детали — в центральной части кадра, потому что края могут обрезаться в карточках и миниатюрах
- **Общий стиль:** тёмное фэнтези, грязноватая рисованная иллюстрация в духе комикса и туши, как у портретов ботов и изображений магазина: жирные чёрные контуры, сухая кисть, приглушённые землистые цвета и один яркий акцентный свет
- **Фон:** тёмный, не перегруженный деталями, чтобы предмет читался даже в маленьком размере
- **Без текста:** никаких букв, цифр, надписей и водяных знаков; руны и символы — только абстрактные
- **Без персонажей:** не показывать людей и лица; экипировка и предметы должны быть пустыми или самостоятельными объектами

**Общий negative prompt (добавлять к каждому промпту):**
```text
no text, no letters, no numbers, no watermark, no signature, no UI, no card border, no frame, no modern objects, no cartoon clipart, no flat vector art, no low-poly 3D, no oversaturated colors, no characters, no human faces
```

---

## 1. Железная клятва

- **ID:** `iron_oath`
- **Файл:** `public/img/tower/relics/webp/IronOath.webp`
- **Эффект:** все бойцы получают +12% здоровья
- **Цветовой акцент:** `#8fb7ff` (холодный синий)
- **Описание (RU):** Тяжёлый железный нагрудник, скованный древней клятвой. Трещины в потемневшем металле светятся холодным синим светом, укрепляя здоровье всех бойцов отряда.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of the Iron Oath: a massive blackened iron breastplate with riveted overlapping plates and a heavy iron chain wrapped across its chest, empty hollow armor with no wearer, cold blue magical light seeping through deep cracks and engraved abstract oath marks, faint frost mist and floating iron dust, standing on a cracked stone pedestal in a dark ancient armory, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with cold blue accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 2. Точильный камень

- **ID:** `whetstone`
- **Файл:** `public/img/tower/relics/webp/Whetstone.webp`
- **Эффект:** все бойцы наносят +12% урона атаками
- **Цветовой акцент:** `#f0a35e` (огненно-оранжевый)
- **Описание (RU):** Грубый точильный камень, на котором лежит потёртый клинок. От его кромки срываются оранжевые искры, а каждый удар бойцов становится сильнее.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a whetstone: a rough blue-gray sharpening stone block with a single broad battle-worn sword blade resting diagonally across it, the freshly sharpened edge glowing hot orange and throwing bright sparks, a few droplets of honing oil on the stone, dark smoky workshop background with drifting embers, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with fiery orange accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 3. Барабан ярости

- **ID:** `frenzy_drum`
- **Файл:** `public/img/tower/relics/webp/FrenzyDrum.webp`
- **Эффект:** скорость атаки всех бойцов +12%
- **Цветовой акцент:** `#f07a8c` (багрово-розовый)
- **Описание (RU):** Боевой барабан из потёртой багровой кожи с железными заклёпками. Его дробь разгоняет кровь и ускоряет атаки всех бойцов.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a frenzy war drum: a crude battle-worn war drum with taut crimson hide, dark iron studs and a reinforced wooden rim, two crossed bone drumsticks frozen in mid-strike above the skin, glowing rose-red shockwave rings and tiny sparks radiating from each impact, torn dark banners in the background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with blood-rose accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 4. Пластинчатое сердце

- **ID:** `plated_heart`
- **Файл:** `public/img/tower/relics/webp/PlatedHeart.webp`
- **Эффект:** все бойцы получают +6 брони
- **Цветовой акцент:** `#e3b964` (старое золото)
- **Описание (RU):** Сердце-реликварий, заключённое в слоистые стальные пластины. Тёплое золотое свечение в стыках дарует всем бойцам дополнительную броню.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a plated heart: a sculpted heart-shaped reliquary armored in overlapping burnished steel plates with rivets and reinforced edges, a warm golden crystal core glowing through the narrow gaps between the plates, small golden sparks and metal dust floating around it, resting on a dark carved stone pedestal, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with warm old-gold accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 5. Арканный фокус

- **ID:** `arcane_focus`
- **Файл:** `public/img/tower/relics/webp/ArcaneFocus.webp`
- **Эффект:** сила способностей всех бойцов +18%
- **Цветовой акцент:** `#a98bf5` (фиолетовый)
- **Описание (RU):** Осколок фиолетового кристалла, парящий в разорванном кольце из тёмного камня. Собранная в нём сила усиливает способности всех бойцов.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of an arcane focus: a jagged violet crystal core hovering inside a broken ring of black carved stone fragments, thin tendrils of purple arcane energy spiraling into the crystal, a few small crystal shards levitating around the ring, faint violet mist and glowing dust in the air, dark stone chamber background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with rich violet accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 6. Вампирский клык

- **ID:** `vampiric_fang`
- **Файл:** `public/img/tower/relics/webp/VampiricFang.webp`
- **Эффект:** все бойцы восстанавливают 8% нанесённого атакой урона
- **Цветовой акцент:** `#c25f8a` (тёмный розово-малиновый)
- **Описание (RU):** Изогнутый древний клык в потемневшей серебряной оправе. Алые капли, застывшие у острия, позволяют бойцам восстанавливать здоровье за счёт нанесённого урона.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a vampiric fang: a long curved ancient ivory fang set in tarnished silver filigree with a small dark crimson gem, the sharp tip glowing with deep blood-red light, several glowing crimson droplets suspended in the air around it, a faint ribbon of dark red mist curling upward, resting on a black velvet cloth over cold stone, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with dark rose-crimson accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 7. Плащ уклонения

- **ID:** `dodge_cloak`
- **Файл:** `public/img/tower/relics/webp/DodgeCloak.webp`
- **Эффект:** все бойцы получают +8% шанса уклонения
- **Цветовой акцент:** `#7fda9c` (изумрудно-зелёный)
- **Описание (RU):** Потрёпанный зелёный плащ, который колышется, словно от внезапного ветра. Его край растворяется в изумрудной дымке, помогая бойцам уходить от ударов.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a dodge cloak: an empty worn dark forest-green hooded cloak billowing in mid-air as if caught in a sudden wind, no wearer and no visible face inside the hood, tarnished silver clasp shaped like a feather, the lower hem dissolving into emerald green mist with a faint ghostly afterimage trailing behind it, small floating leaves and soft green sparks, dark stone floor below, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with emerald accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 8. Глаз охотника

- **ID:** `hunter_eye`
- **Файл:** `public/img/tower/relics/webp/HunterEye.webp`
- **Эффект:** все бойцы получают +12% шанса критического удара
- **Цветовой акцент:** `#ffb45e` (янтарный)
- **Описание (RU):** Медный талисман в форме раскрытого глаза с янтарным зрачком. Он замечает слабое место в обороне врага и повышает шанс критического удара.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a hunter's eye talisman: an ornate aged brass medallion shaped like a wide-open predatory eye with a glowing amber iris and dark carved pupil, a thin sharp arrowhead and a worn leather cord attached below it, a focused beam of warm amber light cutting through faint dust in the air, dark forest-stone background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with amber-gold accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 9. Монета Мидаса

- **ID:** `midas_coin`
- **Файл:** `public/img/tower/relics/webp/MidasCoin.webp`
- **Эффект:** даёт +2 золота после каждого пройденного этажа
- **Цветовой акцент:** `#f6dfa4` (тёплое золото)
- **Описание (RU):** Древняя золотая монета с абстрактным солнцем вместо герба. По её краю стекает расплавленное золото, приносящее дополнительное золото после каждого этажа.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of the Midas coin: a large ancient gold coin hovering above a small stack of worn coins, an abstract sunburst and crown relief on its face with no letters or numbers, molten gold dripping slowly from the coin's lower edge in glowing drops, warm golden dust and tiny sparks swirling around it, dark marble surface and smoky charcoal background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with warm gold accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 10. Фолиант этажей

- **ID:** `scholar_tome`
- **Файл:** `public/img/tower/relics/webp/ScholarTome.webp`
- **Эффект:** даёт +1 опыт отряда после каждого пройденного этажа
- **Цветовой акцент:** `#93a1b3` (серо-синий, сланцевый)
- **Описание (RU):** Старый фолиант, чьи страницы складываются в парящую лестницу. Каждая пройденная ступень даёт отряду дополнительный опыт.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of the Scholar Tome: a thick worn leather-bound book lying open, its glowing parchment pages lifting into the air and folding into a miniature floating spiral staircase that rises above the book, soft slate-blue light between the pages, a few loose pages and dust motes drifting around the steps, dark old library stones in the background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with cold slate-blue accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 11. Каменное сердце

- **ID:** `stone_heart`
- **Файл:** `public/img/tower/relics/webp/StoneHeart.webp`
- **Эффект:** даёт дополнительное сердце на этот забег
- **Цветовой акцент:** `#ff9a5a` (огненно-коралловый)
- **Описание (RU):** Грубое каменное сердце, расколотое светящимися оранжевыми трещинами. Его жар дарует ещё одно сердце на этот забег.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a stone heart: a heavy rough-hewn heart-shaped boulder floating just above a dark ritual pedestal, deep jagged cracks splitting the stone and glowing with molten orange light, small embers and ash flakes rising from the fissures, warm orange rim light on the rough rock texture, dark volcanic cave background with faint smoke, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with fiery coral-orange accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## 12. Военный сундук

- **ID:** `war_chest`
- **Файл:** `public/img/tower/relics/webp/WarChest.webp`
- **Эффект:** сразу даёт 6 золота
- **Цветовой акцент:** `#e3b964` (бронзово-золотой)
- **Описание (RU):** Побитый в боях походный сундук, окованный железом и стянутый кожаными ремнями. Внутри ждёт горсть золота, которая сразу пополняет казну.

**Prompt (EN):**
```text
Dark fantasy game relic illustration of a war chest: a compact battle-scarred field strongbox reinforced with dark iron bands, rivets and crossed leather straps, its lid slightly open and overflowing with old gold coins, warm golden light spilling from inside, a few coins scattered on the stone floor and a couple of golden sparks in the air, dark smoky encampment background, gritty hand-inked comic style, bold black ink outlines, dry-brush painted textures, muted earthy palette with bronze-gold accent glow, dramatic spotlight, centered hero object, landscape 3:2, no characters, no text, no letters, no numbers, no watermark
```

---

## Сводная таблица

| # | Реликвия | ID | Файл | Цвет |
|---|----------|----|------|------|
| 1 | Железная клятва | `iron_oath` | `IronOath.webp` | `#8fb7ff` |
| 2 | Точильный камень | `whetstone` | `Whetstone.webp` | `#f0a35e` |
| 3 | Барабан ярости | `frenzy_drum` | `FrenzyDrum.webp` | `#f07a8c` |
| 4 | Пластинчатое сердце | `plated_heart` | `PlatedHeart.webp` | `#e3b964` |
| 5 | Арканный фокус | `arcane_focus` | `ArcaneFocus.webp` | `#a98bf5` |
| 6 | Вампирский клык | `vampiric_fang` | `VampiricFang.webp` | `#c25f8a` |
| 7 | Плащ уклонения | `dodge_cloak` | `DodgeCloak.webp` | `#7fda9c` |
| 8 | Глаз охотника | `hunter_eye` | `HunterEye.webp` | `#ffb45e` |
| 9 | Монета Мидаса | `midas_coin` | `MidasCoin.webp` | `#f6dfa4` |
| 10 | Фолиант этажей | `scholar_tome` | `ScholarTome.webp` | `#93a1b3` |
| 11 | Каменное сердце | `stone_heart` | `StoneHeart.webp` | `#ff9a5a` |
| 12 | Военный сундук | `war_chest` | `WarChest.webp` | `#e3b964` |

## Как использовать в UI

- **Карточка выбора реликвии:** разместить изображение сверху как баннер в области 3:2 (`aspect-ratio: 3 / 2`, `object-fit: cover`, `object-position: center`), под ним — название, описание и действие «Взять». Пока картинки нет, оставлять текущий `relic-glyph` как фолбэк.
- **Миниатюра в панели башни:** использовать то же изображение, обрезанное по центру в небольшой квадрат или круг (`object-fit: cover`), рядом с названием реликвии. Если картинка не загрузилась, показывать символ (`relic.glyph`).
- **Цвет:** сохранять `--relic-tone` для рамки, свечения и акцентов карточки — цвета в таблице совпадают с `tone` в `TOWER_RELICS`.
- **Доступность:** у декоративного изображения ставить `alt=""`, так как название реликвии уже есть текстом рядом.
- **Подключение:** рекомендуется отдельная карта соответствий, чтобы не менять данные реликвий:

```ts
export const TOWER_RELIC_ART: Record<string, string> = {
  iron_oath: '/img/tower/relics/webp/IronOath.webp',
  whetstone: '/img/tower/relics/webp/Whetstone.webp',
  frenzy_drum: '/img/tower/relics/webp/FrenzyDrum.webp',
  plated_heart: '/img/tower/relics/webp/PlatedHeart.webp',
  arcane_focus: '/img/tower/relics/webp/ArcaneFocus.webp',
  vampiric_fang: '/img/tower/relics/webp/VampiricFang.webp',
  dodge_cloak: '/img/tower/relics/webp/DodgeCloak.webp',
  hunter_eye: '/img/tower/relics/webp/HunterEye.webp',
  midas_coin: '/img/tower/relics/webp/MidasCoin.webp',
  scholar_tome: '/img/tower/relics/webp/ScholarTome.webp',
  stone_heart: '/img/tower/relics/webp/StoneHeart.webp',
  war_chest: '/img/tower/relics/webp/WarChest.webp',
};
```
