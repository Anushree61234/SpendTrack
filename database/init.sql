-- SpendTrack Database Initialization
-- Phase 1.2 — Run this in MySQL Workbench or MySQL CLI
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_0900_ai_ci

CREATE DATABASE IF NOT EXISTS spendtrack_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE spendtrack_db;

-- Confirm creation
SELECT
  SCHEMA_NAME       AS `Database`,
  DEFAULT_CHARACTER_SET_NAME AS `Charset`,
  DEFAULT_COLLATION_NAME      AS `Collation`
FROM information_schema.SCHEMATA
WHERE SCHEMA_NAME = 'spendtrack_db';

