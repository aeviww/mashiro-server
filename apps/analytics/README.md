# mashiro analytics

## Локальный запуск

Укажите `POSTHOG_KEY` в `apps/analytics/.env`. Выполните из корня проекта с Node.js 22.22.3+ и Bun

```sh
bun install --frozen-lockfile
cd apps/analytics
bun run start
```

Проверьте [http://127.0.0.1:8788/health](http://127.0.0.1:8788/health). Ожидаемый статус - 204.
