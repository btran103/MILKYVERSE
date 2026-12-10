-- =================================================================================
-- MILKYVERSE UNIFIED DATABASE SCHEMA & FULL SEED DATA (SINGLE SQL FILE - MYSQL 8.0+)
-- Bao gồm đầy đủ 27 Bảng thực thể + 7 Tài khoản phân quyền + 23 Danh mục + 213 Món
-- + 23 Topping + 20 Nguyên liệu & Lô FEFO + Công thức + Khuyến mãi + Đánh giá mẫu
-- =================================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `milkyverse_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `milkyverse_db`;

-- =================================================================================
-- PHẦN I: ĐỊNH NGHĨA CẤU TRÚC 27 BẢNG (DDL SCHEMA)
-- =================================================================================

-- 1. USERS
CREATE TABLE IF NOT EXISTS `Users` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `FullName` VARCHAR(100) NOT NULL,
    `Email` VARCHAR(150) NOT NULL UNIQUE,
    `PasswordHash` VARCHAR(255) NOT NULL,
    `PhoneNumber` VARCHAR(20) NOT NULL DEFAULT '',
    `Address` VARCHAR(255) NOT NULL DEFAULT '',
    `AvatarUrl` TEXT NULL,
    `Role` VARCHAR(50) NOT NULL DEFAULT 'Customer',
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `IsEmailVerified` TINYINT(1) NOT NULL DEFAULT 0,
    `VerificationCode` VARCHAR(20) NOT NULL DEFAULT '',
    `VerificationCodeExpiresAt` DATETIME NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. EMAIL VERIFICATIONS
CREATE TABLE IF NOT EXISTS `EmailVerifications` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `Email` VARCHAR(150) NOT NULL,
    `Code` VARCHAR(10) NOT NULL,
    `ExpiresAt` DATETIME NOT NULL,
    `IsUsed` TINYINT(1) NOT NULL DEFAULT 0,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. CATEGORIES
CREATE TABLE IF NOT EXISTS `Categories` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `Name` VARCHAR(100) NOT NULL,
    `Slug` VARCHAR(120) NOT NULL UNIQUE,
    `Description` VARCHAR(500) NOT NULL DEFAULT '',
    `ImageUrl` VARCHAR(255) NOT NULL DEFAULT '',
    `DisplayOrder` INT NOT NULL DEFAULT 0,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `CategoryType` VARCHAR(30) NOT NULL DEFAULT 'DRINK'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. PRODUCTS
CREATE TABLE IF NOT EXISTS `Products` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `CategoryId` INT NOT NULL,
    `Name` VARCHAR(150) NOT NULL,
    `Slug` VARCHAR(160) NOT NULL UNIQUE,
    `Description` VARCHAR(1000) NOT NULL DEFAULT '',
    `BasePrice` DECIMAL(12,2) NOT NULL,
    `ImageUrl` VARCHAR(500) NOT NULL DEFAULT '',
    `ImagePlaceholder` VARCHAR(200) NULL,
    `IsBestSeller` TINYINT(1) NOT NULL DEFAULT 0,
    `IsNew` TINYINT(1) NOT NULL DEFAULT 0,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `StockStatus` INT NOT NULL DEFAULT 1,
    `ProductType` VARCHAR(30) NOT NULL DEFAULT 'DRINK',
    `SpicyLevel` INT NULL DEFAULT 0,
    `AllowSpicyCustomization` TINYINT(1) NOT NULL DEFAULT 0,
    `AllowSauceCustomization` TINYINT(1) NOT NULL DEFAULT 0,
    `DefaultSauce` VARCHAR(100) NOT NULL DEFAULT 'Tương ớt cay nồng',
    `PortionDescription` VARCHAR(100) NOT NULL DEFAULT '1 phần',
    CONSTRAINT `FK_Products_Categories` FOREIGN KEY (`CategoryId`) REFERENCES `Categories` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. COMBO ITEMS
CREATE TABLE IF NOT EXISTS `ComboItems` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `ComboProductId` INT NOT NULL,
    `IncludedProductId` INT NOT NULL,
    `Quantity` INT NOT NULL DEFAULT 1,
    `CustomNotes` VARCHAR(200) NOT NULL DEFAULT '',
    CONSTRAINT `FK_ComboItems_ComboProduct` FOREIGN KEY (`ComboProductId`) REFERENCES `Products` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_ComboItems_IncludedProduct` FOREIGN KEY (`IncludedProductId`) REFERENCES `Products` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. INGREDIENTS
CREATE TABLE IF NOT EXISTS `Ingredients` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `Name` VARCHAR(100) NOT NULL,
    `Unit` VARCHAR(20) NOT NULL DEFAULT 'g',
    `CurrentStock` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `MinAlertThreshold` DECIMAL(12,2) NOT NULL DEFAULT 100.00,
    `UnitCost` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `CategoryType` VARCHAR(50) NOT NULL DEFAULT 'BEVERAGE',
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. STOCK BATCHES (FEFO)
CREATE TABLE IF NOT EXISTS `StockBatches` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `IngredientId` INT NOT NULL,
    `BatchNumber` VARCHAR(50) NOT NULL,
    `ManufactureDate` DATETIME NOT NULL,
    `ExpiryDate` DATETIME NOT NULL,
    `InitialQuantity` DECIMAL(12,2) NOT NULL,
    `CurrentQuantity` DECIMAL(12,2) NOT NULL,
    `UnitCost` DECIMAL(12,2) NOT NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_StockBatches_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. PURCHASE RECEIPTS & ITEMS
CREATE TABLE IF NOT EXISTS `PurchaseReceipts` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `ReceiptCode` VARCHAR(50) NOT NULL,
    `SupplierName` VARCHAR(150) NOT NULL DEFAULT '',
    `CreatedByUserId` INT NULL,
    `TotalCost` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Completed',
    `Notes` VARCHAR(500) NOT NULL DEFAULT '',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_PurchaseReceipts_Users` FOREIGN KEY (`CreatedByUserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `PurchaseReceiptItems` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `PurchaseReceiptId` INT NOT NULL,
    `IngredientId` INT NOT NULL,
    `Quantity` DECIMAL(12,2) NOT NULL,
    `UnitPrice` DECIMAL(12,2) NOT NULL,
    `BatchNumber` VARCHAR(50) NOT NULL DEFAULT '',
    `ExpiryDate` DATETIME NOT NULL,
    CONSTRAINT `FK_PurchaseReceiptItems_Receipts` FOREIGN KEY (`PurchaseReceiptId`) REFERENCES `PurchaseReceipts` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PurchaseReceiptItems_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. STOCK AUDITS & ITEMS
CREATE TABLE IF NOT EXISTS `StockAudits` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `AuditCode` VARCHAR(50) NOT NULL,
    `AuditedByUserId` INT NULL,
    `AuditDate` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Completed',
    `Notes` VARCHAR(500) NOT NULL DEFAULT '',
    CONSTRAINT `FK_StockAudits_Users` FOREIGN KEY (`AuditedByUserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `StockAuditItems` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `StockAuditId` INT NOT NULL,
    `IngredientId` INT NOT NULL,
    `SystemQuantity` DECIMAL(12,2) NOT NULL,
    `ActualQuantity` DECIMAL(12,2) NOT NULL,
    `Variance` DECIMAL(12,2) NOT NULL,
    `Reason` VARCHAR(255) NOT NULL DEFAULT '',
    CONSTRAINT `FK_StockAuditItems_Audits` FOREIGN KEY (`StockAuditId`) REFERENCES `StockAudits` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_StockAuditItems_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. TOPPINGS
CREATE TABLE IF NOT EXISTS `Toppings` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `IngredientId` INT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `PortionAmount` DECIMAL(12,2) NOT NULL DEFAULT 40.00,
    `IsAvailable` TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT `FK_Toppings_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. RECIPES & RECIPE INGREDIENTS
CREATE TABLE IF NOT EXISTS `Recipes` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `ProductId` INT NOT NULL,
    `Size` VARCHAR(30) NOT NULL DEFAULT 'Standard',
    `Notes` VARCHAR(255) NOT NULL DEFAULT '',
    CONSTRAINT `FK_Recipes_Products` FOREIGN KEY (`ProductId`) REFERENCES `Products` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `RecipeIngredients` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `RecipeId` INT NOT NULL,
    `IngredientId` INT NOT NULL,
    `Amount` DECIMAL(12,2) NOT NULL,
    CONSTRAINT `FK_RecipeIngredients_Recipes` FOREIGN KEY (`RecipeId`) REFERENCES `Recipes` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_RecipeIngredients_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. ORDERS
CREATE TABLE IF NOT EXISTS `Orders` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `OrderCode` VARCHAR(50) NOT NULL UNIQUE,
    `UserId` INT NULL,
    `PayOsOrderCode` BIGINT NULL,
    `Subtotal` DECIMAL(12,2) NOT NULL,
    `DiscountAmount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `ShippingFee` DECIMAL(12,2) NOT NULL DEFAULT 15000.00,
    `TotalAmount` DECIMAL(12,2) NOT NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'PendingConfirmation',
    `PaymentStatus` VARCHAR(30) NOT NULL DEFAULT 'Unpaid',
    `PaymentMethod` VARCHAR(30) NOT NULL DEFAULT 'COD',
    `CustomerName` VARCHAR(100) NOT NULL,
    `CustomerPhone` VARCHAR(20) NOT NULL,
    `ShippingAddress` VARCHAR(255) NOT NULL,
    `Note` VARCHAR(500) NOT NULL DEFAULT '',
    `CancelReason` VARCHAR(500) NULL,
    `PaymentExpiresAt` DATETIME NULL,
    `PaidAt` DATETIME NULL,
    `PaymentConfirmedByUserId` INT NULL,
    `PaymentConfirmedByName` VARCHAR(150) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    CONSTRAINT `FK_Orders_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 13. PAYMENT TRANSACTIONS (MOMO / SEPAY / ONLINE)
CREATE TABLE IF NOT EXISTS `PaymentTransactions` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `OrderId` INT NOT NULL,
    `UserId` INT NULL,
    `MomoOrderId` VARCHAR(100) NOT NULL UNIQUE,
    `PayOsOrderCode` BIGINT NULL,
    `PayOsPaymentLinkId` VARCHAR(100) NULL,
    `RequestId` VARCHAR(100) NOT NULL UNIQUE,
    `TransactionId` VARCHAR(100) NOT NULL DEFAULT '',
    `PaymentMethod` VARCHAR(30) NOT NULL DEFAULT 'MOMO',
    `Amount` DECIMAL(14,2) NOT NULL,
    `PaymentStatus` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `PayUrl` VARCHAR(2000) NOT NULL DEFAULT '',
    `QrCodeUrl` VARCHAR(2000) NOT NULL DEFAULT '',
    `Deeplink` VARCHAR(2000) NOT NULL DEFAULT '',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `PaymentExpiresAt` DATETIME NOT NULL,
    `PaidAt` DATETIME NULL,
    `TransactionResponse` LONGTEXT NOT NULL,
    CONSTRAINT `FK_PaymentTransactions_Orders` FOREIGN KEY (`OrderId`) REFERENCES `Orders` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PaymentTransactions_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 14. ORDER DETAILS & ITEM OPTIONS
CREATE TABLE IF NOT EXISTS `OrderDetails` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `OrderId` INT NOT NULL,
    `ProductId` INT NULL,
    `ProductName` VARCHAR(150) NOT NULL,
    `ItemType` VARCHAR(30) NOT NULL DEFAULT 'DRINK',
    `Size` VARCHAR(30) NOT NULL DEFAULT 'M',
    `SugarLevel` VARCHAR(30) NOT NULL DEFAULT '100%',
    `IceLevel` VARCHAR(30) NOT NULL DEFAULT '100%',
    `SpicyLevel` VARCHAR(50) NOT NULL DEFAULT 'Không cay',
    `DippingSauce` VARCHAR(100) NOT NULL DEFAULT 'Tương ớt',
    `PortionSize` VARCHAR(50) NOT NULL DEFAULT 'Tiêu chuẩn',
    `UnitPrice` DECIMAL(12,2) NOT NULL,
    `Quantity` INT NOT NULL DEFAULT 1,
    `TotalPrice` DECIMAL(12,2) NOT NULL,
    `IsCustomDIY` TINYINT(1) NOT NULL DEFAULT 0,
    `CustomNotes` VARCHAR(500) NOT NULL DEFAULT '',
    CONSTRAINT `FK_OrderDetails_Orders` FOREIGN KEY (`OrderId`) REFERENCES `Orders` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_OrderDetails_Products` FOREIGN KEY (`ProductId`) REFERENCES `Products` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `OrderItemOptions` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `OrderDetailId` INT NOT NULL,
    `ToppingId` INT NULL,
    `ToppingName` VARCHAR(100) NOT NULL,
    `Price` DECIMAL(12,2) NOT NULL,
    `Quantity` INT NOT NULL DEFAULT 1,
    CONSTRAINT `FK_OrderItemOptions_OrderDetails` FOREIGN KEY (`OrderDetailId`) REFERENCES `OrderDetails` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 15. DELIVERY ASSIGNMENTS (SHIPPER & COD COLLECTION)
CREATE TABLE IF NOT EXISTS `DeliveryAssignments` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `OrderId` INT NOT NULL UNIQUE,
    `ShipperId` INT NOT NULL,
    `AssignedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `PickedUpAt` DATETIME NULL,
    `DeliveredAt` DATETIME NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Assigned',
    `CodAmount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `IsCodCollected` TINYINT(1) NOT NULL DEFAULT 0,
    `CodCollectedAt` DATETIME NULL,
    `CollectedByUserId` INT NULL,
    `CodReconciled` TINYINT(1) NOT NULL DEFAULT 0,
    `FailureReason` VARCHAR(255) NOT NULL DEFAULT '',
    `Notes` VARCHAR(500) NOT NULL DEFAULT '',
    `ProofImageUrl` VARCHAR(500) NOT NULL DEFAULT '',
    CONSTRAINT `FK_DeliveryAssignments_Orders` FOREIGN KEY (`OrderId`) REFERENCES `Orders` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_DeliveryAssignments_Shippers` FOREIGN KEY (`ShipperId`) REFERENCES `Users` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16. ORDER STATUS HISTORIES
CREATE TABLE IF NOT EXISTS `OrderStatusHistories` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `OrderId` INT NOT NULL,
    `Status` VARCHAR(50) NOT NULL,
    `Note` VARCHAR(255) NOT NULL DEFAULT '',
    `ChangedByUserId` INT NULL,
    `ChangedByName` VARCHAR(150) NULL,
    `ChangedByRole` VARCHAR(50) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_OrderStatusHistories_Orders` FOREIGN KEY (`OrderId`) REFERENCES `Orders` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 17. PROMOTIONS
CREATE TABLE IF NOT EXISTS `Promotions` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `Code` VARCHAR(50) NOT NULL UNIQUE,
    `Description` VARCHAR(255) NOT NULL DEFAULT '',
    `DiscountPercent` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    `DiscountAmount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `MinOrderValue` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `MaxUsage` INT NOT NULL DEFAULT 1000,
    `UsedCount` INT NOT NULL DEFAULT 0,
    `StartDate` DATETIME NOT NULL,
    `EndDate` DATETIME NOT NULL,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 18. INVENTORY TRANSACTIONS
CREATE TABLE IF NOT EXISTS `InventoryTransactions` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `IngredientId` INT NOT NULL,
    `TransactionType` VARCHAR(30) NOT NULL DEFAULT 'IMPORT',
    `Quantity` DECIMAL(12,2) NOT NULL,
    `BalanceAfter` DECIMAL(12,2) NOT NULL,
    `ReferenceType` VARCHAR(50) NOT NULL DEFAULT '',
    `ReferenceId` VARCHAR(50) NOT NULL DEFAULT '',
    `Note` VARCHAR(255) NOT NULL DEFAULT '',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_InventoryTransactions_Ingredients` FOREIGN KEY (`IngredientId`) REFERENCES `Ingredients` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 19. CHAT SESSIONS & CHAT MESSAGES (AI BARISTA AGENT)
CREATE TABLE IF NOT EXISTS `ChatSessions` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `UserId` INT NULL,
    `SessionTitle` VARCHAR(150) NOT NULL DEFAULT 'Trò chuyện mới',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    CONSTRAINT `FK_ChatSessions_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `ChatMessages` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `SessionId` INT NOT NULL,
    `SenderRole` VARCHAR(20) NOT NULL DEFAULT 'User',
    `Content` LONGTEXT NOT NULL,
    `SuggestedDrinkJson` LONGTEXT NULL,
    `ToolCallsJson` LONGTEXT NULL,
    `AgentPayloadJson` LONGTEXT NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_ChatMessages_ChatSessions` FOREIGN KEY (`SessionId`) REFERENCES `ChatSessions` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 20. FAVORITE RECIPES & AI CART ITEMS
CREATE TABLE IF NOT EXISTS `FavoriteRecipes` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `UserId` INT NULL,
    `SessionId` INT NULL,
    `RecipeName` VARCHAR(150) NOT NULL,
    `TeaBaseId` VARCHAR(50) NOT NULL DEFAULT 'black_tea',
    `TeaBaseName` VARCHAR(100) NOT NULL DEFAULT '',
    `MilkId` VARCHAR(50) NOT NULL DEFAULT 'fresh_milk',
    `MilkName` VARCHAR(100) NOT NULL DEFAULT '',
    `Size` VARCHAR(20) NOT NULL DEFAULT 'M',
    `SugarLevel` VARCHAR(20) NOT NULL DEFAULT '50%',
    `IceLevel` VARCHAR(20) NOT NULL DEFAULT '70%',
    `ToppingIdsJson` TEXT NOT NULL,
    `ToppingNamesJson` TEXT NOT NULL,
    `UnitPrice` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `Notes` VARCHAR(500) NOT NULL DEFAULT '',
    `IsReferenceFormula` TINYINT(1) NOT NULL DEFAULT 0,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_FavoriteRecipes_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `AICartItems` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `UserId` INT NULL,
    `SessionId` INT NULL,
    `ProductId` INT NULL,
    `ProductName` VARCHAR(150) NOT NULL,
    `ItemType` VARCHAR(30) NOT NULL DEFAULT 'DRINK',
    `ImageUrl` VARCHAR(500) NOT NULL DEFAULT '',
    `Size` VARCHAR(30) NOT NULL DEFAULT 'M',
    `SugarLevel` VARCHAR(30) NOT NULL DEFAULT '50%',
    `IceLevel` VARCHAR(30) NOT NULL DEFAULT '70%',
    `SpicyLevel` VARCHAR(50) NOT NULL DEFAULT 'Không cay',
    `DippingSauce` VARCHAR(100) NOT NULL DEFAULT 'Tương ớt',
    `PortionSize` VARCHAR(50) NOT NULL DEFAULT 'Tiêu chuẩn',
    `UnitPrice` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `Quantity` INT NOT NULL DEFAULT 1,
    `TotalPrice` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `IsCustomDIY` TINYINT(1) NOT NULL DEFAULT 0,
    `CustomNotes` VARCHAR(500) NOT NULL DEFAULT '',
    `ToppingsJson` TEXT NOT NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 21. PRODUCT REVIEWS
CREATE TABLE IF NOT EXISTS `ProductReviews` (
    `Id` INT AUTO_INCREMENT PRIMARY KEY,
    `ProductId` INT NOT NULL,
    `UserId` INT NOT NULL,
    `UserName` VARCHAR(100) NOT NULL,
    `UserAvatar` TEXT NULL,
    `Rating` INT NOT NULL DEFAULT 5,
    `Verdict` VARCHAR(50) NOT NULL DEFAULT 'Rất ngon',
    `Comment` VARCHAR(1000) NOT NULL,
    `IsVerifiedPurchase` TINYINT(1) NOT NULL DEFAULT 1,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `FK_ProductReviews_Products` FOREIGN KEY (`ProductId`) REFERENCES `Products` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_ProductReviews_Users` FOREIGN KEY (`UserId`) REFERENCES `Users` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =================================================================================
-- PHẦN II: DỮ LIỆU KHỞI TẠO CHUẨN (SEED DATA)
-- =================================================================================

-- 1. TÀI KHOẢN PHÂN QUYỀN MẪU (7 TÀI KHOẢN)
INSERT IGNORE INTO `Users` (`Id`, `FullName`, `Email`, `PasswordHash`, `PhoneNumber`, `Address`, `AvatarUrl`, `Role`, `IsActive`, `IsEmailVerified`, `CreatedAt`) VALUES
(1, 'Quản trị viên MilkyVerse', 'admin@milkyverse.com', '$2a$11$ovHkOBdXQdGSYnBVlzD6/./vYqss6Pg9o.Bv2TvQg4fql9LURekJa', '0901234567', 'Số 1 Đường Thiên Hà, Quận 1, TP.HCM', NULL, 'Admin', 1, 1, NOW()),
(2, 'Lê Quản Lý (Cửa hàng trưởng)', 'manager@milkyverse.com', '$2a$11$1MSeb2YX1IvXl8gp3yQ8iu27j/exXW2YXbghNTnB1K.jQIq3Ec6Dy', '0903334455', 'Số 88 Đường Vũ Trụ, Quận 1, TP.HCM', NULL, 'Manager', 1, 1, NOW()),
(3, 'Nguyễn Barista & Bếp (Nhân viên quầy)', 'staff@milkyverse.com', '$2a$11$jL.tNt/U3WOVwzubFNbbtuQrLVbAlfx4lmzAomXZ1wPO6EusQ2exm', '0909876543', 'Chi nhánh MilkyVerse Quận 3, TP.HCM', NULL, 'Staff', 1, 1, NOW()),
(4, 'Phạm Thủ Kho (Quản lý kho & FEFO)', 'warehouse@milkyverse.com', '$2a$11$YvlP.Wju8Y2M9QvnHuP5f.RPqeSpzbCqtIy1cgGPKDMhvS9NizXrm', '0911223344', 'Kho Tổng MilkyVerse, Bình Thạnh, TP.HCM', NULL, 'WarehouseStaff', 1, 1, NOW()),
(5, 'Hoàng Giao Hàng (Shipper MilkyVerse)', 'shipper@milkyverse.com', '$2a$11$IW6vp7AxU5LoBK9gbjdcnek5rH3jzGcRqk6PEuGU6JXML4UmUYz8i', '0977889900', 'Đội Giao Vận MilkyVerse Galaxy Express', NULL, 'DeliveryStaff', 1, 1, NOW()),
(6, 'Trần Bảo Ngọc (Khách VIP)', 'khachhang@milkyverse.com', '$2a$11$gJY44Ocfk2EAiQ2p0jWjE.zMOkQhIt3MtgOAfATrEPjAEaCHs4Y3a', '0988776655', '123 Đường Sữa Tươi, Phường Bến Nghé, Quận 1, TP.HCM', NULL, 'Customer', 1, 1, NOW()),
(7, 'Nguyễn Thu Ngân (Phục vụ tại quầy)', 'quay@milkyverse.com', '$2a$11$EF8j0hdFZ0Fd9JnNwT7HlehrVgII70L36k7Vd5cTdkmtHSosyZrEe', '0908889999', 'Chi nhánh MilkyVerse Quận 1, TP.HCM', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80', 'Staff', 1, 1, NOW());

-- (Danh mục và Sản phẩm được tách riêng vào 01_thuc_uong.sql, 02_do_an.sql, 03_combo_do_an.sql)

-- 4. NGUYÊN LIỆU KHO (20 NGUYÊN LIỆU)
INSERT IGNORE INTO `Ingredients` (`Id`, `Name`, `Unit`, `CurrentStock`, `MinAlertThreshold`, `UnitCost`, `CategoryType`, `IsActive`) VALUES
(1, 'Cốt Hồng Trà Ceylon', 'ml', 24550, 3000, 30, 'BEVERAGE', 1),
(2, 'Cốt Lục Trà Lài', 'ml', 20000, 3000, 35, 'BEVERAGE', 1),
(3, 'Cốt Ô Long Rang Khói', 'ml', 18000, 2500, 45, 'BEVERAGE', 1),
(4, 'Sữa Tươi Thanh Trùng Dalat', 'ml', 29850, 5000, 50, 'BEVERAGE', 1),
(5, 'Nước Đường Mía Tự Nhiên', 'ml', 39925, 5000, 15, 'BEVERAGE', 1),
(6, 'Trân Châu Đen Hoàng Kim', 'g', 15000, 2000, 50, 'BEVERAGE', 1),
(7, 'Trân Châu Trắng 3Q Giòn', 'g', 12000, 1500, 65, 'BEVERAGE', 1),
(8, 'Kem Phô Mai Cheese Foam', 'g', 8000, 1000, 110, 'BEVERAGE', 1),
(9, 'Cá Viên Thượng Hạng', 'piece', 1200, 200, 800, 'FOOD', 1),
(10, 'Bò Viên Gân Giòn', 'piece', 900, 150, 1200, 'FOOD', 1),
(11, 'Chân Gà Rút Xương Tươi', 'g', 20000, 3000, 110, 'FOOD', 1),
(12, 'Khoai Tây Sợi Nhập Khẩu', 'g', 25000, 4000, 65, 'FOOD', 1),
(13, 'Phô Mai Que Mozzarella', 'piece', 450, 80, 4500, 'FOOD', 1),
(14, 'Bánh Tráng Phơi Sương Tây Ninh', 'g', 10000, 2000, 40, 'FOOD', 1),
(15, 'Trứng Cút Tươi', 'piece', 1500, 300, 1000, 'FOOD', 1),
(16, 'Mì Sợi Hàn Quốc Nongshim', 'portion', 300, 50, 9000, 'FOOD', 1),
(17, 'Bò Mỹ Ba Chỉ Cuộn', 'g', 15000, 2500, 250, 'FOOD', 1),
(18, 'Cơm Nguội Chiên Hạt Tơi', 'portion', 200, 40, 5000, 'FOOD', 1),
(19, 'Xúc Xích Đức Xông Khói', 'piece', 500, 100, 4000, 'FOOD', 1),
(20, 'Nước Sốt Thái Chua Cay Đặc Chế', 'ml', 10000, 1500, 80, 'FOOD', 1);

-- 5. LÔ NGUYÊN LIỆU QUẢN LÝ HẠN DÙNG FEFO (6 LÔ)
INSERT IGNORE INTO `StockBatches` (`Id`, `IngredientId`, `BatchNumber`, `ManufactureDate`, `ExpiryDate`, `InitialQuantity`, `CurrentQuantity`, `UnitCost`, `CreatedAt`) VALUES
(1, 1, 'LOT-TEA-20261001', '2026-10-02 01:13:45', '2027-10-17 01:13:45', 30000, 25000, 30, NOW()),
(2, 4, 'LOT-MILK-20261014', '2026-10-15 01:13:45', '2026-10-29 01:13:45', 40000, 30000, 28, NOW()),
(3, 9, 'LOT-FBALL-20261010', '2026-10-11 01:13:45', '2027-01-17 01:13:45', 1500, 1200, 800, NOW()),
(4, 11, 'LOT-CHICK-20261012', '2026-10-13 01:13:45', '2026-12-17 01:13:45', 25000, 20000, 110, NOW()),
(5, 12, 'LOT-POT-20261005', '2026-10-06 01:13:45', '2027-04-17 01:13:45', 30000, 25000, 65, NOW()),
(6, 4, 'LOT-573322', '2026-12-02 05:00:22', '2027-10-09 00:00:00', 90, 90, 50, NOW());

-- 6. TOPPING ĐỒ UỐNG & ĂN KÈM (23 LOẠI)
INSERT IGNORE INTO `Toppings` (`Id`, `IngredientId`, `Name`, `Price`, `PortionAmount`, `IsAvailable`) VALUES
(1, 6, 'Trân châu hoàng kim', 10000, 45, 1),
(2, 6, 'Trân châu trắng', 10000, 45, 1),
(3, 6, 'Trân châu đen', 8000, 45, 1),
(4, 6, 'Trân châu đường đen', 10000, 50, 1),
(5, 6, 'Trân châu mini', 8000, 40, 1),
(6, 6, 'Pudding trứng', 10000, 60, 1),
(7, 6, 'Pudding socola', 10000, 60, 1),
(8, 6, 'Thạch trái cây', 8000, 45, 1),
(9, 6, 'Thạch dừa', 8000, 45, 1),
(10, 6, 'Thạch cà phê', 8000, 45, 1),
(11, 6, 'Thạch nha đam', 8000, 50, 1),
(12, 6, 'Thạch phô mai', 12000, 40, 1),
(13, 6, 'Flan', 12000, 70, 1),
(14, 6, 'Đậu đỏ', 8000, 45, 1),
(15, 6, 'Hạt thủy tinh', 10000, 45, 1),
(16, 6, 'Kem cheese', 15000, 50, 1),
(17, 6, 'Kem trứng', 15000, 50, 1),
(18, 6, 'Kem muối', 15000, 50, 1),
(19, 6, 'Oreo nghiền', 8000, 30, 1),
(20, 6, 'Sương sáo', 8000, 45, 1),
(21, 13, 'Thêm Phô Mai Kéo Sợi (Món Ăn)', 12000, 40, 1),
(22, 15, 'Thêm Trứng Ốp La Lòng Đào', 8000, 1, 1),
(23, 19, 'Thêm Xúc Xích Đức Chiên', 12000, 1, 1);

-- 7. ĐỊNH LƯỢNG CÔNG THỨC PHA CHẾ (2 CÔNG THỨC)
INSERT IGNORE INTO `Recipes` (`Id`, `ProductId`, `Size`, `Notes`) VALUES
(1, 1, 'M', 'Công thức chuẩn Size M'),
(2, 1, 'L', 'Công thức chuẩn Size L');

INSERT IGNORE INTO `RecipeIngredients` (`Id`, `RecipeId`, `IngredientId`, `Amount`) VALUES
(1, 1, 1, 150),
(2, 1, 4, 80),
(3, 1, 5, 25),
(4, 2, 1, 200),
(5, 2, 4, 110),
(6, 2, 5, 35);

-- 8. MÃ KHUYẾN MÃI & VOUCHER
INSERT IGNORE INTO `Promotions` (`Id`, `Code`, `Description`, `DiscountPercent`, `DiscountAmount`, `MinOrderValue`, `MaxUsage`, `UsedCount`, `StartDate`, `EndDate`, `IsActive`) VALUES
(1, 'MILKYNEW', 'Giảm 20% cho khách hàng mới trải nghiệm vũ trụ Milkyverse', 20, 0, 50000, 500, 0, NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), 1),
(2, 'FREESHIP', 'Miễn phí vận chuyển 15.000đ cho đơn hàng từ 99.000đ', 0, 15000, 99000, 1000, 0, NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), 1),
(3, 'COMBOANVAT', 'Giảm thêm 25.000đ cho hóa đơn có món ăn vặt và trà sữa từ 150.000đ', 0, 25000, 150000, 300, 0, NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), 1),
(4, '#MK2095F54', 'Voucher ưu đãi tri ân khách hàng MilkyVerse - Giảm ngay 25.000đ', 0, 25000, 40000, 10000, 0, NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), 1),
(5, 'AIBARISTA', 'Giảm 30.000đ theo tư vấn AI Barista cho đơn từ 120.000đ', 0, 30000, 120000, 500, 0, NOW(), DATE_ADD(NOW(), INTERVAL 180 DAY), 1);

-- 9. ĐÁNH GIÁ KHÁCH HÀNG MẪU (5 ĐÁNH GIÁ THỰC TẾ)
INSERT IGNORE INTO `ProductReviews` (`Id`, `ProductId`, `UserId`, `UserName`, `UserAvatar`, `Rating`, `Verdict`, `Comment`, `IsVerifiedPurchase`, `CreatedAt`) VALUES
(1, 1, 6, 'Trần Bảo Ngọc', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80', 5, 'Rất ngon / Chuẩn vị', 'Trà sữa nướng trân châu hoàng kim đỉnh chóp! Trân châu mềm dẻo thấm vị đường đen, vị trà đậm đà không bị ngọt gắt.', 1, NOW()),
(2, 189, 6, 'Lê Minh Quân', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80', 5, 'Hương vị đậm đà', 'Mì cay 7 cấp độ ăn kèm trà dâu macchiato là combo chân ái luôn. Cửa hàng giao nhanh đúng 20 phút là có hàng nóng hổi.', 1, NOW()),
(3, 49, 6, 'Hoàng Yến Nhi', 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80', 5, 'Cực kỳ hài lòng', 'Món signature hôm nay ngon xuất sắc, lớp kem cheese béo mặn sánh mịn, uống kèm trân châu 3Q giòn sần sật cực mê!', 1, NOW()),
(4, 164, 6, 'Đặng Tuấn Anh', 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80', 5, 'Đáng đồng tiền', 'Cá viên chiên mẹt thập cẩm sốt Thái đậm đà, nước sốt chấm thần thánh ăn cuốn miệng dã man. 5 sao cho chất lượng phục vụ!', 1, NOW()),
(5, 201, 6, 'Nguyễn Thảo Ly', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80', 5, 'Combo siêu tiết kiệm', 'Combo ăn kèm vừa no bụng vừa tiết kiệm được 25k, trà sữa đậm vị trà còn đồ ăn vặt thì giao đến vẫn nóng giòn!', 1, NOW());

SET FOREIGN_KEY_CHECKS = 1;
