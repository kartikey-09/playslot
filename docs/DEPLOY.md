# Deploy

## Live demo on Render

https://playslot-6xy7.onrender.com

`render.yaml` describes the app and its database for [Render](https://render.com). New versions go live by themselves:

1. A push to `main` starts GitHub Actions, which runs all tests.
2. When they pass, Render builds the same commit and switches to it. When one fails, the live site stays as it is.

By hand: **Manual Deploy**, then **Deploy latest commit** on the service page.

### Set the admin password

Render made a random one at the start. To choose your own:

1. Open the `playslot` service, then **Environment**, then **Edit**.
2. Click the eye beside `ADMIN_PASSWORD`, and type a new one with 12 to 128 characters.
3. Choose **Save and deploy**. The new password works about a minute later, and everyone signed in as admin is signed out.

### Set it up again in another account

1. Connect GitHub to Render with access to this repository, then open
   https://dashboard.render.com/blueprint/new?repo=https://github.com/kartikey-09/playslot
2. Choose **Apply** (or **Deploy Blueprint**). The first build takes several minutes.
3. The address is shown on the `playslot` service page. The admin password is under **Environment**, `ADMIN_PASSWORD`.

On the free plan the app sleeps after 15 minutes without visitors, and the next visit takes about a minute. The free
database ends after 30 days.

## Any other host

Any host that runs a container works. Give it an empty PostgreSQL database and these settings. Do not reuse a database
that had demo data: its demo player and demo admin would stay active.

| Setting | Value |
|---|---|
| `DATABASE_URL` | Connection string. The database user must be allowed to create the `btree_gist` extension |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin account. At least 12 characters. To change the password, change the setting and start the app again with it |
| `SEED_DEMO` | `false`. The demo player's password is public |
| `COOKIE_SECURE` | `true` (the default), and serve the app over https |
| `TRUST_PROXY` | Number of proxies in front of the app. `1` behind a single proxy, `3` on Render |

The health check is `GET /api/health`. Migrations run at start and are safe when several copies start together.
