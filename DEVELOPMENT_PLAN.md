# After Chess — План доработки, реализации на сервере и варианты хостинга

> **Статус проекта**: Рабочий прототип авто-батлера (auto-battler) в браузере с авторитарным сервером.
> **Стек**: TypeScript, Node.js (Express + ws), Babylon.js, Vite.
> **Режимы**: PvP матчи (до 8 игроков) + Башня (roguelike PvE).

---

## 1. Анализ текущего состояния

### 1.1 Архитектура

| Компонент | Технологии | Особенности |
|-----------|------------|-------------|
| **Сервер** | `src/server/` — Express + `ws` (WebSocket) | Авторитарный игровой цикл, тик 100 мс, комнаты, боты, 튜нинг/карты через API |
| **Клиент** | `src/client/` — Babylon.js 8.x, Vite | 3D-сцена, предсказание анимаций, HUD, магазин, скамьи, синергии |
| **Шейред** | `src/shared/` — типы, контент (юниты, синергии), баланс | Общий код сервера/клиента, `content.ts` — единственный источник правды |
| **Инструменты** | `tools/unit-lab/`, `tools/map-lab/` | Редакторы юнитов и карт (локально) |

### 1.2 Игровая механика (из `mechanics.md`)

- **Поле**: 8×8, у каждого игрока половина (ряды 4–7).
- **Бой**: полностью серверный, тик 100 мс, лимит 45 с.
- **Юниты**: 24 базовых (6 рас × 4 класса), 10 синергий с порогами 2/4/6/8.
- **Экономика**: магазин 5 слотов, пул общий, звездность 1★→2★→3★ (×1.8 / ×3.2 к HP/ATK/SpellPower).
- **Боты**: 3 уровня сложности (easy/normal/hard) по профилю игрока.
- **Режим «Башня»**: одиночный roguelike с модификаторами волн и реликвиями.

### 1.3 Сильные стороны

✅ Авторитарный сервер — нет читерства.  
✅ Чёткая разделение клиент/сервер (shared types).  
✅ Богатая система синергий (10 шт., кросc-расовые бонусы).  
✅ Башня — отдельный режим с прогрессией.  
✅ Система тюнинга и карт через API (live-редактирование баланса).  
✅ WebSocket с реконнектом, наблюдатели, эхо-бои при нечётном числе.

### 1.4 Технический долг / риски

| Проблема | Описание | Приоритет |
|----------|----------|-----------|
| **Нет БД** | Сессии, профили, прогресс Башни — только в памяти. Перезапуск = потеря данных. | 🔴 Критично |
| **Нет авторизации** | Имя + токен в localStorage, нет валидации, легко подделать. | 🔴 Критично |
| **Нет HTTPS/WSS** | На проде браузеры блокируют смешанный контент. | 🔴 Критично |
| **Single-process** | Один Node-процесс — не масштабируется, SPOF. | 🟡 Важно |
| **Нет мониторинга** | Нет логов, метрик, трейсинга, алертов. | 🟡 Важно |
| **Нет rate-limit / DDoS защиты** | Легко положить сервер спамом WS-сообщений. | 🟡 Важно |
| **Клиент: бандл ~3-5 Мб** | Babylon.js + шрифты + ассеты — долго грузится на 3G. | 🟢 Желательно |
| **Нет CI/CD** | Сборка и деплой вручную. | 🟢 Желательно |

---

## 2. План доработки (Roadmap)

### Этап 0: Фундамент (1–2 недели) — *блокирующий для продакшена*

| Задача | Описание | Файлы / Заметки |
|--------|----------|-----------------|
| **0.1 PostgreSQL + Prisma** | Схема: `User`, `Session`, `Profile`, `TowerRun`, `MatchHistory`, `Inventory`, `ShopPurchase`. | `prisma/schema.prisma`, `src/server/db.ts` |
| **0.2 Авторизация (JWT + HttpOnly cookie)** | Регистрация/логин, рефреш-токены, защита WS-хендшейка. | `src/server/auth.ts`, `src/client/net.ts` |
| **0.3 HTTPS / WSS** | Let's Encrypt (Certbot) + Nginx reverse proxy. | `nginx.conf`, `docker-compose.yml` |
| **0.4 Rate limiting** | `express-rate-limit` на REST, кастомный лимит WS-сообщений (на IP + userId). | `src/server/middleware/rateLimit.ts` |
| **0.5 Graceful shutdown** | SIGTERM: закрыть WS, отдать сохранение состояния комнат, завершить процесс. | `src/server/index.ts` |

---

### Этап 1: Персистентность и профиль (2–3 недели)

| Задача | Описание |
|--------|----------|
| **1.1 Профиль игрока** | Уровень профиля (XP за матчи), ранг (F–A), аватар, рамки, титлы. Сохранение в БД. |
| **1.2 История матчей** | Сохранение `MatchStats` каждого игрока, реплеи (сжатые снапшоты боя). |
| **1.3 Прогресс Башни** | `towerBestFloor`, прокачанные улучшения (`towerUpgrades`), ежедневный XP-кап. |
| **1.4 Инвентарь / Магазин** | Купленные карты, скины, рамки аватара. Валюта «Пепел» (ash). |
| **1.5 Лидерборды** | Топ по рангу, по этажам Башни, по winrate. Обновление через cron (pg_cron или отдельный worker). |

---

### Этап 2: Масштабирование сервера (2–3 недели)

| Задача | Описание |
|--------|----------|
| **2.1 Redis Pub/Sub** | Масштаб: несколько инстансов `GameServer` за Nginx. Комнаты шардируются по коду комнаты. Pub/Sub для межпроцессных событий (игрок переподключился к другому инстансу). |
| **2.2 Sticky Sessions (WS)** | Nginx `ip_hash` или cookie-based affinity, либо Redis-backed session store. |
| **2.3 Stateless GameServer** | Вынос состояния комнат в Redis (или в память + синк при миграции). Короткие матчи — можно держать в памяти, но с возможностью восстановления из БД. |
| **2.4 Отдельный Matchmaker Service** | Очередь quick-play, баланс команд, ELO/MMR. Вынести из `RoomManager`. |
| **2.5 Worker для тяжёлых задач** | Генерация реплеев, расчёт лидербордов, рассылка пушей — в BullMQ/Redis queue. |

---

### Этап 3: Качество жизни и контент (после запуска, итеративно)

| Задача | Описание |
|--------|----------|
| **3.1 Реплей-система** | Сохранение полного лога боя (снапшоты 100 мс) → просмотр в клиенте с таймлайном. |
| **3.2 Спектрейт-режим** | URL `/watch/:roomCode` — наблюдение за чужой игрой без участия. |
| **3.3 Турнирные лобби** | Бracket-генерация, BO3/BO5, стример-оверлей. |
| **3.4 Новые юниты / синергии** | Через `tuning.json` + Map Lab — без деплоя. |
| **3.5 Мобильная адаптация** | Touch-управление, упрощённый HUD, PWA (service worker). |
| **3.6 Локализация** | EN / RU (уже есть база), инфраструктура i18n. |
| **3.7 Звук / VFX** | Unit voice lines,krit/hit sounds, партикл-системы в Babylon. |

---

### Этап 4: DevOps / Наблюдаемость (параллельно)

| Задача | Инструменты |
|--------|-------------|
| **4.1 CI/CD** | GitHub Actions: lint → typecheck → test → build → docker push → deploy (SSH/ArgoCD). |
| **4.2 Логирование** | Pino / Winston → Loki / ELK. Корреляция `requestId` через WS. |
| **4.3 Метрики** | Prometheus (`prom-client`): `rooms_active`, `players_online`, `battle_duration_ms`, `ws_messages_sec`, `db_query_latency`. Grafana дашборды. |
| **4.4 Трейсинг** | OpenTelemetry (Node + Browser) → Tempo / Jaeger. |
| **4.5 Алерты** | Telegram / Discord webhook: сервер down, >80% CPU, ошибки 5xx > 1%/min. |
| **4.6 Бэкапы БД** | `pg_dump` в S3-совместимое хранилище (MinIO / R2 / S3) каждые 6 ч. Point-in-time recovery (WAL-G). |

---

## 3. Реализация на сервере (Production Checklist)

### 3.1 Инфраструктура (Docker Compose пример)

```yaml
# docker-compose.yml
version: '3.8'
services:
  nginx:
    image: nginx:alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./certbot/conf:/etc/letsencrypt:ro
      - ./certbot/www:/var/www/certbot:ro
    depends_on: [app]

  app:
    build: .
    environment:
      - NODE_ENV=production
      - PORT=3001
      - DATABASE_URL=postgresql://user:pass@db:5432/afterchess
      - REDIS_URL=redis://redis:6379
      - JWT_SECRET=${JWT_SECRET}
      - TUNING_TOKEN=${TUNING_TOKEN}
      - MAPS_TOKEN=${MAPS_TOKEN}
    depends_on: [db, redis]
    deploy:
      replicas: 2  # за Nginx sticky sessions
    restart: unless-stopped

  db:
    image: pgvector/pgvector:pg16  # если нужны embeddings для матчей
    environment:
      - POSTGRES_DB=afterchess
      - POSTGRES_USER=user
      - POSTGRES_PASSWORD=pass
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes", "--maxmemory", "256mb", "--maxmemory-policy", "allkeys-lru"]
    volumes:
      - redisdata:/data
    restart: unless-stopped

  certbot:
    image: certbot/certbot
    volumes:
      - ./certbot/conf:/etc/letsencrypt
      - ./certbot/www:/var/www/certbot
    entrypoint: "/bin/sh -c 'trap exit TERM; while :; do certbot renew; sleep 12h & wait $${!}; done'"

volumes:
  pgdata:
  redisdata:
```

### 3.2 Nginx конфиг (WebSocket + HTTPS)

```nginx
# nginx.conf
upstream app_backend {
  least_conn;
  server app:3001;
  keepalive 64;
}

map $http_upgrade $connection_upgrade {
  default upgrade;
  ''      close;
}

server {
  listen 80;
  server_name your-domain.com;
  location /.well-known/acme-challenge/ { root /var/www/certbot; }
  location / { return 301 https://$host$request_uri; }
}

server {
  listen 443 ssl http2;
  server_name your-domain.com;

  ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  ssl_ciphers HIGH:!aNULL:!MD5;

  # Static assets (Vite build output)
  location /assets/ {
    alias /app/dist/assets/;
    expires 1y;
    add_header Cache-Control "public, immutable";
  }
  location /img/ { alias /app/dist/img/; expires 1y; }
  location /fonts/ { alias /app/dist/fonts/; expires 1y; }

  # REST API
  location /api/ {
    proxy_pass http://app_backend;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 2m;
  }

  # WebSocket
  location /ws/ {
    proxy_pass http://app_backend;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 86400;
    proxy_send_timeout 86400;
  }

  # SPA fallback
  location / {
    proxy_pass http://app_backend;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

### 3.3 Добавить в `src/server/index.ts`

```ts
// Graceful shutdown
let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[shutdown] ${signal} received, closing...`);
  // 1. Прекратить принимать новые WS
  wss.close();
  // 2. Дать 5 сек на завершение боев
  await new Promise(r => setTimeout(r, 5000));
  // 3. Сохранить состояние комнат в БД (если нужно)
  // await persistRooms(manager.rooms);
  // 4. Закрыть HTTP сервер
  server.close(() => process.exit(0));
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Health check для k8s / Docker
app.get('/healthz', (_req, res) => res.json({ ok: true, uptime: process.uptime() }));
app.get('/readyz', async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
    await redis.ping();
    res.json({ ok: true });
  } catch { res.status(503).json({ ok: false }); }
});
```

### 3.4 Миграции БД (Prisma schema — ключевые модели)

```prisma
// prisma/schema.prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql", url = env("DATABASE_URL") }

model User {
  id            String    @id @default(uuid())
  email         String    @unique
  passwordHash  String
  name          String    @unique
  avatar        String    @default("knight")
  frame         String    @default("default")
  profileLevel  Int       @default(1)
  profileXp     Int       @default(0)
  ash           Int       @default(0)      // валюта магазина
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  sessions      Session[]
  towerRun      TowerRun?
  matches       MatchHistory[]
  inventory     InventoryItem[]
  purchases     ShopPurchase[]
}

model Session {
  id        String   @id @default(uuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  token     String   @unique @default(uuid())
  expiresAt DateTime
  createdAt DateTime @default(now())
  @@index([userId])
}

model TowerRun {
  id            String   @id @default(uuid())
  userId        String   @unique
  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  bestFloor     Int      @default(0)
  upgrades      Json     @default("{}")   // { "relicName": level }
  dailyXpEarned Int      @default(0)
  lastDailyReset DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

model MatchHistory {
  id          String   @id @default(uuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  roomCode    String
  placement   Int
  totalPlayers Int
  victory     Boolean
  rounds      Int
  stats       Json     // MatchStats
  createdAt   DateTime @default(now())
  @@index([userId, createdAt])
}

model InventoryItem {
  id        String   @id @default(uuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  itemId    String   // map skin, avatar frame, title, etc.
  equipped  Boolean  @default(false)
  acquiredAt DateTime @default(now())
  @@unique([userId, itemId])
}

model ShopPurchase {
  id        String   @id @default(uuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  itemId    String
  price     Int      // в пепле
  createdAt DateTime @default(now())
}
```

---

## 4. Варианты бесплатного хостинга

> ⚠️ **Важно**: Бесплатные тарифы подходят для **демо / тестов / MVP**. Для продакшена с реальными игроками нужен платный VPS (от $4–6/мес) или выделенный сервер.

| Платформа | Что даёт бесплатно | Ограничения | Подходит для After Chess? |
|-----------|-------------------|-------------|---------------------------|
| **Railway** | $5 кредит/мес (≈ 500 ч контейнера), PostgreSQL, Redis, публичный домен, авто-деплой из GitHub | После исчерпания кредита — остановка. Нет постоянного бесплатного тиера. | ✅ **Лучший для старта** — простой деплой Docker, есть БД, WebSocket работает. |
| **Render** | Web Service (512 MB RAM, 0.1 CPU), PostgreSQL (90 дней), Redis (25 MB), кастомный домен, HTTPS | Спит после 15 мин неактивности (холодный старт 30–60 с). WebSocket может разрываться при сне. | ⚠️ **Только для демо** — сна ломает WS-соединения. |
| **Fly.io** | 3 shared-cpu-1x VM (256 MB RAM) + 3 GB IPv4, Postgres (пробный), WireGuard VPN | Нужен платёжный профиль (карта). Бесплатные allowance списываются по часам. | ✅ **Хорошо** — нет сна, есть любые порты, любой протокол. Нужна карта для верификации. |
| **Oracle Cloud Free Tier** | **Всегда бесплатно**: 4 Ampere ARM CPU, 24 GB RAM, 200 GB Block Volume, 10 TB трафика/мес, 2 VPS (VM.Standard.A1.Flex) | ARM-архитектура (нужен multi-arch Docker), сложная настройка, жесткий лимит на создание аккаунтов. | ✅ **Лучший для продакшена бесплатно** — полноценные VPS, не спит, свои IP. Сложнее старт. |
| **Google Cloud Run** | 2 млн запросов/мес, 360k vCPU-секунд, 180k GiB-секунд, HTTPS, автоскейл до 0 | **HTTP-only** (нет нативных WebSocket), cold start, нужен Cloud SQL (платный) для БД. | ❌ **Не подходит** — WebSocket не работает нативно (нужен WebSocket proxy / Cloud Run v2 с sidecar). |
| **AWS Free Tier** | EC2 t2/t3.micro (750 ч/мес 12 мес), RDS db.t3.micro (750 ч/мес 12 мес), ElastiCache micro | Только 12 месяцев. После — платный. Нужна карта. | ⚠️ **Для тестов года** — потом миграция. |
| **Hetzner Cloud** | **Нет бесплатного тиера**, но **CX22 (2 vCPU, 4 GB RAM, 40 GB SSD) = €4.15/мес** | Платный, но дешевле аналогов. Расположение: Нюрнберг / Фалькенشتיין / Хельсинки / Ашберн. | ✅ **Лучший price/performance для продакшена** — не «бесплатно», но реально доступно. |
| **Vercel / Netlify** | Статический хостинг + Serverless Functions | Только HTTP, нет WebSocket, нет долгих процессов. | ❌ **Только для клиента** (сборка `dist/`). Сервер не развернёшь. |
| **GitHub Codespaces / Gitpod** | 60–120 ч/мес бесплатно | Временные dev-окружения, не для публичного хостинга. | ❌ Только для разработки. |

### 4.1 Рекомендуемая стратегия развёртывания

| Этап | Платформа | Почему |
|------|-----------|--------|
| **Dev / Preview PR** | Railway (Preview Deployments) / Render | Авто-деплой из PR, изолированная БД, HTTPS из коробки. |
| **Staging / Demo** | Fly.io (shared-cpu) или Railway | Работает WebSocket, не спит, есть публичный домен. |
| **Production (MVP, < 100 CCU)** | **Oracle Cloud Free Tier** (2x ARM VM) + **Cloudflare Tunnel** (бесплатный DDoS, WAF, cachе) | Бесплатно навсегда, полные VPS, свои IP, можно поставить Docker Swarm / k3s. Cloudflare скрывает Origin IP, даёт DDoS-защиту, кэширует статику. |
| **Production (рост > 100 CCU)** | Hetzner CX32/CPX31 (€8–16/мес) + Cloudflare | Предсказуемая цена, x86, NVMe, отличная сеть. Можно масштабировать вертикально/горизонтально. |

### 4.2 Быстрый старт на Oracle Cloud (инструкция)

1. **Регистрация** → создайте Always Free аккаунт (нужна карта, списания не будет).
2. **Создайте 2 VM**: `VM.Standard.A1.Flex` — 4 OCPU, 24 GB RAM, Ubuntu 22.04 ARM.
3. **Настройте VCN**: Ingress — 22 (SSH), 80, 443, 3001 (опционально, лучше только через Cloudflare).
4. **Установите Docker + Compose**:

```bash
ssh ubuntu@<VM_IP>
sudo apt update && sudo apt install -y docker.io docker-compose-plugin git
sudo usermod -aG docker $USER
newgrp docker
```

5. **Клонируйте репозиторий** и настройте `.env`:

```bash
git clone https://github.com/your/after-chess.git
cd after-chess
cp .env.example .env
# Заполните: JWT_SECRET, TUNING_TOKEN, MAPS_TOKEN, DATABASE_URL (postgres://...), REDIS_URL
```

6. **Поднимите стек** (см. `docker-compose.yml` выше):

```bash
docker compose up -d --build
```

7. **Cloudflare Tunnel** (бесплатно, без открытых портов):

```bash
# На VM
docker run -d --name cloudflared --restart unless-stopped \
  cloudflare/cloudflared:latest tunnel --no-autoupdate run --token <YOUR_TUNNEL_TOKEN>
```

В Cloudflare Dashboard: `Access → Tunnels → Create` → укажите `http://localhost:80` (Nginx внутри Docker network). DNS: `game.yourdomain.com` → Tunnel.

8. **SSL, DDoS, кэш** — всё даёт Cloudflare Free Plan автоматически.

---

## 5. Следующие шаги (Action Items)

| # | Действие | Ответственный | Срок |
|---|----------|---------------|------|
| 1 | Добавить `prisma/schema.prisma`, настроить миграции | Backend | Неделя 1 |
| 2 | Реализовать `auth.ts` (register/login/me, JWT + HttpOnly cookie) | Backend | Неделя 1 |
| 3 | Настроить Docker + Nginx + Certbot локально, проверить WS через HTTPS | DevOps | Неделя 1 |
| 4 | Задеплоить на Railway / Fly.io для staging | DevOps | Неделя 1 |
| 5 | Подключить клиент к staging WS (wss://), проверить реконнект | Frontend | Неделя 2 |
| 6 | Перенести профиль, Башню, инвентарь в БД | Backend | Неделя 2–3 |
| 7 | Добавить rate-limit, graceful shutdown, health checks | Backend | Неделя 2 |
| 8 | Настроить CI/CD (GitHub Actions → Docker Hub / GHCR → Deploy) | DevOps | Неделя 3 |
| 9 | Провести нагрузочное тестирование (k6 / artillery: 200 WS, 50 боев) | QA | Неделя 3 |
| 10 | Продакшн-деплой на Oracle Cloud + Cloudflare Tunnel | DevOps | Неделя 4 |

---

## 6. Полезные ссылки и референции

- **Babylon.js + WebSocket multiplayer**: https://doc.babylonjs.com/features/featuresDeepDive/networking/multiplayer
- **Node.js WS scaling с Redis**: https://github.com/websocket/ws/blob/HEAD/doc/ws.md#using-multiple-wss-servers
- **Prisma + WebSocket sessions**: https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool#serverless-environments--connection-pooling
- **Cloudflare Tunnel для WebSocket**: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/websockets/
- **Oracle Cloud Always Free ARM**: https://www.oracle.com/cloud/free/ (Arm Ampere A1 Flex)
- **Hetzner Cloud prices**: https://www.hetzner.com/cloud
- **k6 WebSocket load test пример**: https://grafana.com/docs/k6/latest/examples/websocket-testing/

---

> **Файл создан**: `2026-12-09`  
> **Версия проекта**: `0.2.0` (package.json)  
> **Автор**: AI-ассистент на основе анализа кодовой базы `auto-flow`

**Примечание**: Этот план — живой документ. Обновляйте чек-листы по мере выполнения задач. Удачи с запуском! 🚀