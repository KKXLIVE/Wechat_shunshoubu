CREATE DATABASE IF NOT EXISTS shunshoubu
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE shunshoubu;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  openid VARCHAR(64) NOT NULL,
  nickname VARCHAR(64) NOT NULL DEFAULT '微信用户',
  avatar_url VARCHAR(512) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_openid (openid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS families (
  id VARCHAR(36) NOT NULL,
  name VARCHAR(64) NOT NULL,
  creator_openid VARCHAR(64) NOT NULL,
  invite_code VARCHAR(16) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_families_invite_code (invite_code),
  KEY idx_families_creator_openid (creator_openid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS family_members (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  family_id VARCHAR(36) NOT NULL,
  openid VARCHAR(64) NOT NULL,
  role ENUM('owner', 'member') NOT NULL DEFAULT 'member',
  nickname_in_family VARCHAR(64) NOT NULL DEFAULT '我',
  notify_enabled TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_family_members_openid (openid),
  KEY idx_family_members_family_id (family_id),
  CONSTRAINT fk_family_members_family FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS common_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  family_id VARCHAR(36) NOT NULL,
  name VARCHAR(64) NOT NULL,
  quick_quantities JSON NOT NULL,
  use_count INT UNSIGNED NOT NULL DEFAULT 0,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_common_items_family_name (family_id, name),
  KEY idx_common_items_family_sort (family_id, sort_order),
  CONSTRAINT fk_common_items_family FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supply_tasks (
  id VARCHAR(36) NOT NULL,
  family_id VARCHAR(36) NOT NULL,
  item_name VARCHAR(64) NOT NULL,
  quantity VARCHAR(64) NOT NULL DEFAULT '不限',
  note VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('pending', 'claimed', 'done') NOT NULL DEFAULT 'pending',
  created_by VARCHAR(64) NOT NULL,
  claimed_by VARCHAR(64) NOT NULL DEFAULT '',
  completed_by VARCHAR(64) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  claimed_at DATETIME NULL,
  completed_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_supply_tasks_family_status_created (family_id, status, created_at),
  KEY idx_supply_tasks_family_status_completed (family_id, status, completed_at),
  CONSTRAINT fk_supply_tasks_family FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
