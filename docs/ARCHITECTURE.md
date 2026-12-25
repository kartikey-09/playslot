# How the parts fit together

One Node.js process serves everything on one port.

```
browser ── Express (api/)
             ├── /api/*       JSON API, PostgreSQL
             └── other paths  Next.js (web/), started by Express as a custom server
```

| Topic | Rule |
|---|---|
| Start | Express reads `WEB_DIR`. If it is set, it loads `next` from that folder and starts it with `next({ dev: false, dir })`. Without it, only the API runs, as in the API tests |
| Pages | Every page is rendered on the server. The home page and the venue page arrive with their data |
| Data for server rendering | Pages call `${API_URL}/...` with the header `x-internal-key: ${INTERNAL_KEY}`. Express sets both variables before it starts Next.js. `INTERNAL_KEY` is new at each start. The key only skips the rate limit, because these calls all come from the server itself. It gives no other right |
| Content security policy | Express makes a nonce for each request and puts the policy in the response and in the request headers. Next.js reads it there and adds the nonce to its scripts. This works only for pages rendered per request, so the root layout calls `await connection()` |
| Rate limits | 300 requests a minute per address for `/api`, and another 300 for pages. Files under `/_next/static` do not count |
| Development | `next dev` runs alone on port 5180 and forwards `/api` to the API on port 3100. `API_URL` defaults to `http://127.0.0.1:3100/api` |

Based on the official guides for the installed version, in `web/node_modules/next/dist/docs/app/guides`:
`custom-server.md`, `content-security-policy.md` and `migrating/from-vite.md`.
