-- Apply down files newest first, by hand. Deletes all attendance.
BEGIN;
DROP TABLE IF EXISTS attendance_records;
DELETE FROM drizzle.__drizzle_migrations WHERE id = (SELECT max(id) FROM drizzle.__drizzle_migrations);
COMMIT;
