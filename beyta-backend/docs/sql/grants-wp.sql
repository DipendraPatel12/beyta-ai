-- Runtime account for OUR tables inside the WordPress database.
-- Run once by a database admin (the app's own write account has no GRANT right).
-- Replace the password. Table-level grants are NOT moved by RENAME TABLE: re-run after a rename.

CREATE USER IF NOT EXISTS 'beyta_ai_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME';
CREATE USER IF NOT EXISTS 'beyta_ai_app'@'localhost'  IDENTIFIED BY 'CHANGE_ME';

-- Preferences: read, create, update. No DELETE, no DROP.
GRANT SELECT, INSERT, UPDATE ON `local`.`wp_beyta_newone_user_preferences` TO 'beyta_ai_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON `local`.`wp_beyta_newone_user_preferences` TO 'beyta_ai_app'@'localhost';

-- History is append-only: read and insert only.
GRANT SELECT, INSERT ON `local`.`wp_beyta_newone_user_preferences_history` TO 'beyta_ai_app'@'127.0.0.1';
GRANT SELECT, INSERT ON `local`.`wp_beyta_newone_user_preferences_history` TO 'beyta_ai_app'@'localhost';
