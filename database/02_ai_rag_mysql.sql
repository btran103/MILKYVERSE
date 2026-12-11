-- MILKYVERSE - RAG schema for MySQL 8.0+
-- Run this script only against the existing milkyverse_db database.
-- Embeddings are stored as JSON text so the schema does not depend on pgvector.

USE `milkyverse_db`;

CREATE TABLE IF NOT EXISTS `AIKnowledgeDocuments` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `Title` VARCHAR(255) NOT NULL,
  `SourceType` VARCHAR(50) NOT NULL DEFAULT 'manual',
  `SourcePath` VARCHAR(1000) NULL,
  `ContentHash` CHAR(64) NULL,
  `Status` VARCHAR(30) NOT NULL DEFAULT 'Pending',
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` DATETIME NULL,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIKnowledgeDocuments_ContentHash` (`ContentHash`),
  KEY `IX_AIKnowledgeDocuments_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIKnowledgeChunks` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `DocumentId` INT NOT NULL,
  `ChunkIndex` INT NOT NULL,
  `Content` LONGTEXT NOT NULL,
  `TokenCount` INT NOT NULL DEFAULT 0,
  `MetadataJson` LONGTEXT NULL,
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIKnowledgeChunks_Document_Chunk` (`DocumentId`, `ChunkIndex`),
  KEY `IX_AIKnowledgeChunks_DocumentId` (`DocumentId`),
  CONSTRAINT `FK_AIKnowledgeChunks_Documents` FOREIGN KEY (`DocumentId`) REFERENCES `AIKnowledgeDocuments` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIEmbeddings` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `ChunkId` INT NOT NULL,
  `Provider` VARCHAR(50) NOT NULL,
  `Model` VARCHAR(150) NOT NULL,
  `Dimensions` INT NOT NULL,
  `VectorJson` LONGTEXT NOT NULL,
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIEmbeddings_ChunkId` (`ChunkId`),
  CONSTRAINT `FK_AIEmbeddings_Chunks` FOREIGN KEY (`ChunkId`) REFERENCES `AIKnowledgeChunks` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIFAQs` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `Question` VARCHAR(1000) NOT NULL,
  `Answer` LONGTEXT NOT NULL,
  `Category` VARCHAR(100) NOT NULL DEFAULT 'General',
  `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `UpdatedAt` DATETIME NULL,
  PRIMARY KEY (`Id`),
  KEY `IX_AIFAQs_Category_IsActive` (`Category`, `IsActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIConversationExamples` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `UserMessage` TEXT NOT NULL,
  `AssistantResponse` LONGTEXT NOT NULL,
  `Category` VARCHAR(100) NOT NULL DEFAULT 'General',
  `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `IX_AIConversationExamples_Category_IsActive` (`Category`, `IsActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIAllergenTypes` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `Name` VARCHAR(100) NOT NULL,
  `Description` VARCHAR(500) NOT NULL DEFAULT '',
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIAllergenTypes_Name` (`Name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIIngredientAllergens` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `IngredientId` INT NOT NULL,
  `AllergenTypeId` INT NOT NULL,
  `Notes` VARCHAR(500) NOT NULL DEFAULT '',
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIIngredientAllergens_Ingredient_Allergen` (`IngredientId`, `AllergenTypeId`),
  CONSTRAINT `FK_AIIngredientAllergens_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE CASCADE,
  CONSTRAINT `FK_AIIngredientAllergens_AllergenTypes` FOREIGN KEY (`AllergenTypeId`) REFERENCES `AIAllergenTypes` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIRecommendationRules` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `Name` VARCHAR(150) NOT NULL,
  `Description` VARCHAR(1000) NOT NULL DEFAULT '',
  `ConditionJson` LONGTEXT NOT NULL,
  `ActionJson` LONGTEXT NOT NULL,
  `Priority` INT NOT NULL DEFAULT 0,
  `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
  `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  KEY `IX_AIRecommendationRules_IsActive_Priority` (`IsActive`, `Priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIUserPreferences` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `UserId` INT NOT NULL,
  `PreferenceType` VARCHAR(100) NOT NULL,
  `ValueJson` LONGTEXT NOT NULL,
  `UpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIUserPreferences_User_Type` (`UserId`, `PreferenceType`),
  CONSTRAINT `FK_AIUserPreferences_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `AIUserRestrictions` (
  `Id` INT NOT NULL AUTO_INCREMENT,
  `UserId` INT NOT NULL,
  `RestrictionType` VARCHAR(100) NOT NULL,
  `ValueJson` LONGTEXT NOT NULL,
  `Notes` VARCHAR(500) NOT NULL DEFAULT '',
  `UpdatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`Id`),
  UNIQUE KEY `UX_AIUserRestrictions_User_Type` (`UserId`, `RestrictionType`),
  CONSTRAINT `FK_AIUserRestrictions_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Kiểm tra: chạy lệnh  SHOW TABLES LIKE 'AI%';  (không truy vấn information_schema để tương thích phpMyAdmin/XAMPP)
