# mashiro share

## Локальный запуск

Выполните из корня проекта с Node.js 22.22.3+ и Bun

```sh
bun install --frozen-lockfile
cd apps/share
bun run start
```

Откройте [http://127.0.0.1:8787](http://127.0.0.1:8787). Для загрузки треков укажите одинаковый `SHARE_TOKEN` в `apps/share/.env` и настройках клиента.
