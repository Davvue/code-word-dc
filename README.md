# code-word-dc

A Discord bot for code words shown on stream. Viewers `/redeem` a phrase and
get a timed role (e.g. an XP booster), drawn at random from a weighted reward
pool. The role is removed again when the time runs out.

## Commands

| Command                            | Who           | What                                                       |
| ---------------------------------- | ------------- | ---------------------------------------------------------- |
| `/redeem <phrase>`                 | Everyone      | Redeem a code word. Each user can redeem a code word once. |
| `/pool create\|delete\|list\|show` | Manage Server | Manage reward pools.                                       |
| `/pool add-option\|remove-option`  | Manage Server | Add or remove a timed role reward and its weight.          |
| `/codeword create\|list\|delete`   | Manage Server | Manage code words. Leave out the phrase to generate one.   |

Redeeming a role you already have adds the new time on top of what's left.

## Setup

Requires Node.js 24.

```sh
npm ci
cp .env.example .env   # then fill in DISCORD_TOKEN
npm run build
npm start
```

| Variable        | Required | Default           |
| --------------- | -------- | ----------------- |
| `DISCORD_TOKEN` | yes      |                   |
| `DB_PATH`       | no       | `data/bot.sqlite` |
| `LOG_LEVEL`     | no       | `info`            |

`LOG_LEVEL` is one of `debug`, `info`, `warn`, `error` or `silent`. Logs go to
stdout (warnings and errors to stderr), one line per entry:

```
2026-12-23T20:00:00.000Z INFO  [redeem] Redeemed code word guild=… user=… role=… minutes=60
```

The bot needs the **Manage Roles** permission, and its role must be above
every role it hands out. Slash commands are registered globally on startup.

### Docker

The sample [`docker-compose.yml`](docker-compose.yml) runs the published
image on a server, with the database in a named volume, log rotation and a
locked-down container:

```sh
cp .env.example .env   # then fill in DISCORD_TOKEN
docker compose up -d
docker compose logs -f bot
```

Update with `docker compose pull && docker compose up -d`. To build and run
the image yourself instead:

```sh
docker build -t code-word-dc .
docker run -e DISCORD_TOKEN=... -v code-word-data:/app/data code-word-dc
```

## Development

```sh
npm test           # Jest
npm run typecheck
npm run lint       # ESLint (includes Prettier)
npm run format     # Prettier --write
```

### Project layout

```
src/
  index.ts          startup: config, database, Discord client
  config.ts         environment variables
  interactions.ts   routes slash commands and autocomplete
  commands/         one module per slash command (loaded automatically)
  rewards/          domain logic: pools, code words, redeeming, expiry
  db/               TypeORM entities, migrations, transaction queue
  utils/            small helpers (formatting, autocomplete, dates)
  types/            shared types
```

Command modules only parse input and format replies; the logic lives in
`src/rewards` and is tested against an in-memory SQLite database.

### Database migrations

Migrations run automatically when the bot starts. After changing an entity:

```sh
npm run migration:generate -- src/db/migrations/<Name>
```

then register the new class in `src/db/migrations/index.ts`.
`npm run migration:show` and `npm run migration:revert` are also available.
