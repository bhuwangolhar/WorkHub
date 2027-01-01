-- Apply down files newest first, by hand. Deletes every department and profile.
BEGIN;
DROP VIEW member_directory;
CREATE VIEW member_directory WITH (security_invoker = true) AS
SELECT m.id, m.org_id, m.user_id, u.full_name, u.email, r.name AS role_name, m.status, m.joined_at
FROM org_members m
JOIN users u ON u.id = m.user_id
JOIN roles r ON r.org_id = m.org_id AND r.id = m.role_id;
GRANT SELECT ON member_directory TO workhub_app;
DROP TABLE member_profiles;
DROP TABLE departments;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
