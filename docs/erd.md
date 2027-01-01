# Data model (Steps 9-22)

```mermaid
erDiagram
  users ||--o{ org_members : "has memberships"
  users |o--o{ organizations : "created"
  users ||--o{ refresh_tokens : "signs in with"
  organizations ||--o{ roles : "defines"
  organizations ||--o{ org_members : "has"
  roles ||--o{ role_permissions : "grants"
  roles ||--o{ org_members : "assigned to"
  organizations ||--o{ invitations : "has"
  roles ||--o{ invitations : "offered by"
  org_members |o--o{ invitations : "sends"
  organizations ||--o{ departments : "has"
  org_members |o--o{ departments : "heads"
  org_members ||--o| member_profiles : "described by"
  departments |o--o{ member_profiles : "contains"
  org_members |o--o{ member_profiles : "manages"
  organizations ||--o{ audit_logs : "records"
  users |o--o{ audit_logs : "acted in"
  org_members ||--o{ attendance_records : "works"
  organizations ||--o{ leave_types : "offers"
  organizations ||--o{ holidays : "observes"
  org_members ||--o{ leave_balances : "holds"
  leave_types ||--o{ leave_balances : "measured by"
  org_members ||--o{ leave_requests : "makes"
  org_members |o--o{ leave_requests : "decides"
  leave_types ||--o{ leave_requests : "of type"
  leave_requests ||--o{ leave_request_events : "has history"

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
  invitations {
    uuid id PK
    uuid org_id FK
    citext email "one open invitation per org"
    uuid role_id FK
    text token_hash UK
    uuid invited_by_member_id FK
    timestamptz expires_at
    timestamptz accepted_at
    timestamptz revoked_at
  }
  departments {
    uuid id PK
    uuid org_id FK
    citext name "unique per org"
    uuid head_member_id FK
  }
  member_profiles {
    uuid member_id PK
    uuid org_id FK
    text job_title
    uuid department_id FK
    uuid manager_member_id FK
    text phone
    date date_of_joining
    text employment_type
  }
  audit_logs {
    bigint id PK
    uuid org_id FK
    uuid actor_member_id "no FK: history survives removal"
    uuid actor_user_id FK
    text action
    text entity_type
    uuid entity_id
    jsonb metadata "ids and names of fields, no personal data"
    text ip
    text user_agent
    timestamptz created_at
  }
  attendance_records {
    uuid id PK
    uuid org_id FK
    uuid member_id FK
    date work_date "one per member per day, in the organization time zone"
    timestamptz check_in_at
    timestamptz check_out_at "null while open, one open per member"
    text source
    text note
  }
  leave_types {
    uuid id PK
    uuid org_id FK
    citext name "unique per org"
    numeric annual_quota_days
    boolean is_paid
  }
  leave_balances {
    uuid id PK
    uuid org_id FK
    uuid member_id FK
    uuid leave_type_id FK
    int year
    numeric allocated_days
    numeric used_days
  }
  holidays {
    uuid id PK
    uuid org_id FK
    date holiday_date "unique per org"
    text name
  }
  leave_requests {
    uuid id PK
    uuid org_id FK
    uuid member_id FK
    uuid leave_type_id FK
    date start_date "no overlap among pending and approved"
    date end_date
    numeric days "working days"
    text reason
    text status
    uuid decided_by_member_id FK
    timestamptz decided_at
    text decision_note
  }
  leave_request_events {
    bigint id PK
    uuid org_id FK
    uuid request_id FK
    text status
    uuid actor_member_id "no FK: history survives removal"
    uuid actor_user_id FK
    text note
  }
```

`created_at` and `updated_at` are omitted from the diagram. `app_metadata` is infrastructure and unrelated to the domain.

## Tenant scoping

| Table              | Scope                                   | Tenant column |
| ------------------ | --------------------------------------- | ------------- |
| users              | Global: one account, many organizations | none          |
| organizations      | Tenant root: each row is a tenant       | `id`          |
| roles              | Tenant                                  | `org_id`      |
| role_permissions   | Tenant                                  | `org_id`      |
| org_members        | Tenant                                  | `org_id`      |
| invitations        | Tenant                                  | `org_id`      |
| departments        | Tenant                                  | `org_id`      |
| member_profiles    | Tenant                                  | `org_id`      |
| audit_logs         | Tenant, append-only                     | `org_id`      |
| attendance_records | Tenant                                  | `org_id`      |
| refresh_tokens     | Global: belongs to a user               | none          |

`member_directory` is a `security_invoker` view over members, users, roles, profiles and departments, used by the member list and directory. References between tenant tables are composite `(org_id, id)` foreign keys; deleting the parent clears only the reference column.

Row-Level Security is enabled and forced on every tenant table (see [ADR-001](decisions/ADR-001-tenant-isolation.md)).

What the database already enforces: child rows reference `roles (org_id, id)`, so a member or a permission cannot point at another organization's role.

## Constraints

| Table            | Primary key                                 | Unique                                                                                                       | Foreign keys (on delete)                                                                                                                | Checks                                                                           |
| ---------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| users            | `pk_users`                                  | `uq_users_email`                                                                                             | none                                                                                                                                    | `ck_users_email_format`, `ck_users_full_name_not_blank`                          |
| organizations    | `pk_organizations`                          | `uq_organizations_slug`                                                                                      | `fk_organizations_created_by_user_id` (set null)                                                                                        | `ck_organizations_name_not_blank`, `_slug_format`, `_plan`, `_working_days`      |
| roles            | `pk_roles`                                  | `uq_roles_org_id_name`, `uq_roles_org_id_id`                                                                 | `fk_roles_org_id` (cascade)                                                                                                             | `ck_roles_name_not_blank`                                                        |
| role_permissions | `pk_role_permissions` (role_id, permission) | none                                                                                                         | `fk_role_permissions_org_id_role_id` (cascade)                                                                                          | `ck_role_permissions_permission_format`                                          |
| org_members      | `pk_org_members`                            | `uq_org_members_org_id_user_id`, `uq_org_members_org_id_id`                                                  | `fk_org_members_org_id` (cascade), `fk_org_members_user_id` (restrict), `fk_org_members_org_id_role_id` (no action)                     | `ck_org_members_status`                                                          |
| refresh_tokens   | `pk_refresh_tokens`                         | `uq_refresh_tokens_token_hash`                                                                               | `fk_refresh_tokens_user_id` (cascade), `fk_refresh_tokens_replaced_by_id` (set null)                                                    | `ck_refresh_tokens_token_hash_format`, `_expires_after_creation`                 |
| invitations      | `pk_invitations`                            | `uq_invitations_token_hash`, `uq_invitations_org_id_id`, `uq_invitations_org_id_email_open` (open rows only) | `fk_invitations_org_id` (cascade), `fk_invitations_org_id_role_id` (no action), `fk_invitations_org_id_invited_by_member_id` (set null) | `ck_invitations_token_hash_format`, `_email_format`, `_not_accepted_and_revoked` |

Indexes beyond the ones those keys create: `idx_organizations_created_by_user_id`, `idx_org_members_user_id`, `idx_org_members_org_id_role_id`, `idx_role_permissions_org_id_role_id`, `idx_refresh_tokens_user_id`, `idx_refresh_tokens_family_id`, `idx_refresh_tokens_replaced_by_id`, `idx_invitations_org_id_role_id`, `idx_invitations_org_id_invited_by_member_id`.

## Roles and permissions

The 22 permission strings and the default role mappings are in `packages/shared/src/permissions.ts`. The database is the source of truth at runtime. Seeding adds missing defaults and never removes a permission.

| Role     | Default permissions                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| owner    | all 22                                                                                                               |
| admin    | all except `org:delete` and `billing:manage`                                                                         |
| manager  | `members:read`, `attendance:read_own`, `attendance:read_team`, `leave:apply`, `leave:approve_team`, `documents:read` |
| employee | `attendance:read_own`, `leave:apply`, `documents:read`                                                               |
