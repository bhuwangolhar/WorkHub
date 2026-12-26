# Data model (Steps 9-10)

```mermaid
erDiagram
  users ||--o{ org_members : "has memberships"
  users |o--o{ organizations : "created"
  users ||--o{ refresh_tokens : "signs in with"
  organizations ||--o{ roles : "defines"
  organizations ||--o{ org_members : "has"
  roles ||--o{ role_permissions : "grants"
  roles ||--o{ org_members : "assigned to"

  users {
    uuid id PK
    citext email UK
    text password_hash
    text full_name
    timestamptz email_verified_at
    boolean is_active
    timestamptz last_login_at
  }
  organizations {
    uuid id PK
    text name
    text slug UK
    text plan "free or pro"
    text timezone
    smallint_array working_days "ISO 1 to 7"
    jsonb settings
    uuid created_by_user_id FK
  }
  roles {
    uuid id PK
    uuid org_id FK
    text name "unique per org"
    boolean is_system
  }
  role_permissions {
    uuid org_id FK
    uuid role_id PK, FK
    text permission PK
  }
  org_members {
    uuid id PK
    uuid org_id FK
    uuid user_id FK
    uuid role_id FK
    text status "active or deactivated"
    timestamptz joined_at
  }
```

`created_at` and `updated_at` are omitted from the diagram. `app_metadata` is infrastructure and unrelated to the domain.

## Tenant scoping

| Table            | Scope                                   | Tenant column |
| ---------------- | --------------------------------------- | ------------- |
| users            | Global: one account, many organizations | none          |
| organizations    | Tenant root: each row is a tenant       | `id`          |
| roles            | Tenant                                  | `org_id`      |
| role_permissions | Tenant                                  | `org_id`      |
| org_members      | Tenant                                  | `org_id`      |
| refresh_tokens   | Global: belongs to a user               | none          |

**Row-Level Security is not enabled yet.** Until Step 12, isolation depends on queries filtering by `org_id`, and no API route exposes these tables.

What the database already enforces: child rows reference `roles (org_id, id)`, so a member or a permission cannot point at another organization's role. These composite keys were planned for Step 12 and are in place early.

## Constraints

| Table            | Primary key                                 | Unique                                                      | Foreign keys (on delete)                                                                                            | Checks                                                                      |
| ---------------- | ------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| users            | `pk_users`                                  | `uq_users_email`                                            | none                                                                                                                | `ck_users_email_format`, `ck_users_full_name_not_blank`                     |
| organizations    | `pk_organizations`                          | `uq_organizations_slug`                                     | `fk_organizations_created_by_user_id` (set null)                                                                    | `ck_organizations_name_not_blank`, `_slug_format`, `_plan`, `_working_days` |
| roles            | `pk_roles`                                  | `uq_roles_org_id_name`, `uq_roles_org_id_id`                | `fk_roles_org_id` (cascade)                                                                                         | `ck_roles_name_not_blank`                                                   |
| role_permissions | `pk_role_permissions` (role_id, permission) | none                                                        | `fk_role_permissions_org_id_role_id` (cascade)                                                                      | `ck_role_permissions_permission_format`                                     |
| org_members      | `pk_org_members`                            | `uq_org_members_org_id_user_id`, `uq_org_members_org_id_id` | `fk_org_members_org_id` (cascade), `fk_org_members_user_id` (restrict), `fk_org_members_org_id_role_id` (no action) | `ck_org_members_status`                                                     |
| refresh_tokens   | `pk_refresh_tokens`                         | `uq_refresh_tokens_token_hash`                              | `fk_refresh_tokens_user_id` (cascade), `fk_refresh_tokens_replaced_by_id` (set null)                                | `ck_refresh_tokens_token_hash_format`, `_expires_after_creation`            |

Indexes beyond the ones those keys create: `idx_organizations_created_by_user_id`, `idx_org_members_user_id`, `idx_org_members_org_id_role_id`, `idx_role_permissions_org_id_role_id`, `idx_refresh_tokens_user_id`, `idx_refresh_tokens_family_id`, `idx_refresh_tokens_replaced_by_id`.

## Roles and permissions

The 22 permission strings and the default role mappings are in `packages/shared/src/permissions.ts`. The database is the source of truth at runtime. Seeding adds missing defaults and never removes a permission.

| Role     | Default permissions                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| owner    | all 22                                                                                                               |
| admin    | all except `org:delete` and `billing:manage`                                                                         |
| manager  | `members:read`, `attendance:read_own`, `attendance:read_team`, `leave:apply`, `leave:approve_team`, `documents:read` |
| employee | `attendance:read_own`, `leave:apply`, `documents:read`                                                               |
