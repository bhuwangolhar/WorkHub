# Deployment (free tier)

```mermaid
flowchart LR
  B[Browser] -->|workhub.bhuvangolhar.space| V[Vercel: static web]
  V -->|/api/* rewrite| R[Render: API container]
  R -->|pooled, workhub_app| N[(Neon Postgres 18)]
  R -->|direct, owner, boot migrations| N
```

## Release flow

Pull request, then CI, then squash merge to `main`. Render deploys after CI passes; Vercel deploys on the push.

## Environment (Render)

| Variable               | Value                                       |
| ---------------------- | ------------------------------------------- |
| NODE_ENV               | production                                  |
| LOG_LEVEL              | info                                        |
| CORS_ORIGINS           | https://workhub.bhuvangolhar.space          |
| TRUST_PROXY            | measured `forwardedHops`                    |
| DATABASE_URL           | pooled string, role `workhub_app` (secret)  |
| DATABASE_DIRECT_URL    | direct string, role `neondb_owner` (secret) |
| DB_POOL_MAX            | 5                                           |
| RUN_MIGRATIONS_ON_BOOT | true                                        |
| JWT_ACCESS_SECRET      | random, at least 32 characters (secret)     |

Render provides `PORT`. Vercel needs no variables.

`APP_URL` defaults to the first `CORS_ORIGINS` value, so invite links point at the web app. Leave `SMTP_URL` unset: Render's free tier blocks SMTP, and invite links are copied by hand.

## Rollback

- **API:** Render, service, Events, roll back to an earlier deploy. Afterwards check that auto-deploy is still on.
- **Web:** Vercel, project, Instant Rollback. Promote the latest deployment again once fixed.
- **Database:** migrations only move forward. Keep them backward compatible (add first, remove in a later release) so older code still runs.

## Backup (manual)

    New-Item -ItemType Directory -Force -Path backups | Out-Null
    $url = Read-Host 'Neon direct owner string, as shown by Neon'
    docker run --rm -v "${PWD}\backups:/backup" postgres:18.7 pg_dump --format=custom --file=/backup/workhub.dump $url

## Keep-alive plan (built in Step 35)

- Monday to Saturday, 10:00-17:00 IST (04:30-11:30 UTC): `GET /api/health` every 10 minutes.
- Never ping `/api/ready`, because it wakes the database.
- Demo reset at 09:50 IST, after a wake ping at 09:47.

## Free-tier limits

- Render: sleeps after 15 idle minutes, about 1 minute to wake, may restart at any time, 750 instance hours per workspace per month, no persistent disk, no SMTP.
- Neon: 100 CU-hours and 1 GB storage per project per month; compute scales to zero after 5 idle minutes.
- Vercel Hobby: personal, non-commercial use.

## Known limitations

- Requests sent straight to the API domain have one proxy hop fewer, so their client IP can be spoofed.
- Vercel preview deployments proxy `/api` to the production API.
- No load testing against hosted services.

## Database roles

The API must connect as `workhub_app` (`DATABASE_URL`) and migrations as the owner (`DATABASE_DIRECT_URL`). The API exits at boot if its role could bypass Row-Level Security.

Rolling the API back to a version from before Step 12 also needs `0006_row_level_security.down.sql`, because older code can't register organizations under Row-Level Security.
