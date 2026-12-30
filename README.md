# mashiro-server

## Локальный запуск

Установите Node.js 22.22.3+ или 24.15+ и Bun 1.3.6+. Из корня проекта выполните

```sh
bun install --frozen-lockfile
bun run dev
```

Откройте [сайт](http://127.0.0.1:3000). API использует порт 3001, авторизация - 3002, локальный PostgreSQL - 5433. Для остановки нажмите Ctrl+C.

Для входа скопируйте нужные параметры из [.env.example](.env.example) в корневой `.env`, укажите Client ID и Client Secret и перезапустите проект.

| Провайдер | Права | Redirect URI |
| --- | --- | --- |
| Яндекс | `login:info login:avatar` | `http://127.0.0.1:3000/auth/yandex/callback` |
| Discord | `identify` | `http://127.0.0.1:3000/auth/discord/callback` |

Для подключения к своей базе PostgreSQL укажите `DATABASE_URL` в `.env`.
