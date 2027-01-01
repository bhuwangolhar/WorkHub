# WorkHub

[![CI](https://github.com/bhuwangolhar/WorkHub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/bhuwangolhar/WorkHub/actions/workflows/ci.yml)

> Multi-tenant office-management SaaS: every organization gets an isolated workspace for members, departments, attendance, leave and documents, with role-based permissions and an audit trail.

**Live demo:** <https://workhub.bhuvangolhar.space> · **Demo login:** _added at Step 23_

> Hosted on free tiers: the first request after an idle period can take about a minute while the server wakes. Details in [docs/deploy.md](docs/deploy.md).

## Run locally

Prerequisites: Docker Desktop and Node.js 26 (see `.nvmrc`).

```bash
git clone [https://github.com/bhuwangolhar/WorkHub](https://github.com/bhuwangolhar/WorkHub)
cd WorkHub
cp .env.example .env
docker compose up --build
```

Then open <http://localhost:8080> (web) and <http://localhost:3000/api/health> (API). On Windows PowerShell use `Copy-Item .env.example .env` instead of `cp`.

Everyday development uses less memory if only the database runs in Docker:

```bash
docker compose up -d postgres
npm ci
npm run dev -w apps/api
```

Stop the compose `api` container first if you run the API on your machine; both use port 3000.

## Web app

```bash
npm run dev -w apps/api
npm run dev -w apps/web
```

Open <http://localhost:5173>. The dev server proxies `/api` to port 3000. Set `API_PROXY_TARGET` if the API runs elsewhere.

## Invitations and email

Compose runs [Mailpit](http://localhost:8025), which catches invitation emails. Without `SMTP_URL`, as in production, no email is sent and the invite link is returned to the inviter to copy.

## Roles and permissions

Each organization has four roles. Owners and admins can edit what the others may do, within fixed limits: the owner role never changes, nobody edits their own role, and nobody can manage a role or a member that can do more than they can. Deleting the organization and billing stay with the owner.

## Attendance

Check-in and check-out use the database clock, and a session belongs to the date of its check-in in the organization's time zone. A forgotten check-out stays open until the person checks out or an admin corrects it, with a reason that is audited. Members with attendance records can be deactivated but not removed.

The monthly report can be exported as CSV. Values that a spreadsheet would run as formulas are escaped.

## Leave setup

Admins define leave types with a yearly quota and a holiday calendar. Balances are created when a type is added or a member joins; for a new year, use **Allocate balances**. Working days exclude the organization's days off and holidays.

A request is approved by the person's direct manager or anyone with approve-all rights, never by themselves (an owner excepted). Overlaps are refused by the database, and approvals lock the balance, so concurrent decisions can't spend the same days ([ADR-004](docs/decisions/ADR-004-leave-concurrency.md)).

## API docs

Swagger UI is at `/api/docs` and the OpenAPI document at `/api/openapi.json`.

## Database

```bash
docker compose up -d --wait postgres
npm run db:migrate
npm run db:seed
npm test
```

To change the schema, edit a `*.schema.ts` file, run `npm run db:generate`, review the SQL, then migrate. See [database conventions](docs/db-conventions.md).

## Authentication

Passwords are hashed with argon2id. A 15-minute access token travels in the `Authorization` header. A rotating refresh token, stored only as a hash, lives in an `HttpOnly` cookie scoped to `/api/v1/auth`. The endpoints are listed in Swagger UI at `/api/docs`.

## Tenants and roles

Everything that belongs to one organization lives under `/api/v1/orgs/:orgId`. The API checks the caller's membership and permissions in the database on every request. Someone who is not a member gets 404, and a member without the permission gets 403. PostgreSQL Row-Level Security enforces the same boundary underneath: see [ADR-001](docs/decisions/ADR-001-tenant-isolation.md).

## Web sign-in

The access token is kept in memory only. On load, the app trades the refresh cookie for a new one; on a 401 it refreshes once and retries. Navigation hides what your role can't use, and the API enforces it regardless.
