# Development

You need Node 24, Chrome for the browser tests, and a PostgreSQL 17 for development and tests:

```bash
docker run -d --name playslot-dev-pg -p 127.0.0.1:5450:5432 \
  -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=playslot_test postgres:17
docker exec playslot-dev-pg sh -c 'until pg_isready -qh 127.0.0.1; do sleep 1; done; createdb -U postgres playslot'
```

API on port 3100:

```bash
cd api && npm ci
DATABASE_URL=postgres://postgres:dev@127.0.0.1:5450/playslot PORT=3100 SEED_DEMO=true \
  ADMIN_EMAIL=admin@playslot.test ADMIN_PASSWORD=play-slot-admin npm run dev
```

Web app on http://localhost:5180, in a second terminal:

```bash
cd web && npm ci && npm run dev
```

## One test suite at a time

| What | Command |
|---|---|
| API, on the PostgreSQL above | `cd api && npm test` |
| Web logic | `cd web && npm test` |
| Browser, against the app on port 3000 | `cd e2e && npm ci && npm test` |
| Code check | `npm run lint` in `api` or `web` |

Set `BASE_URL` for the browser tests if the app is not on port 3000. They create venues named "Test Arena" or
"New Arena" and hide them again afterwards. Wait a minute before you run them again: the app allows 300
requests a minute from one address, and one run uses about 180.
