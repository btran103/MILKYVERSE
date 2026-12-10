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

-- 2. DANH MỤC SẢN PHẨM (23 DANH MỤC)
INSERT IGNORE INTO `Categories` (`Id`, `Name`, `Slug`, `Description`, `ImageUrl`, `DisplayOrder`, `IsActive`, `CategoryType`) VALUES
(1, 'Trà Sữa Truyền Thống', 'tra-sua-truyen-thong', 'Hương vị trà sữa cổ điển đậm đà từ lá hồng trà tuyển chọn và sữa béo ngậy chuẩn vị Đài Loan.', 'https://images.unsplash.com/photo-1558857563-b37cf5311487?w=800&auto=format&fit=crop&q=80', 1, 1, 'DRINK'),
(2, 'Trà Trái Cây', 'tra-trai-cay', 'Thanh mát giải nhiệt với 100% trái cây nhiệt đới tươi ngon tự nhiên giàu vitamin.', 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800&auto=format&fit=crop&q=80', 2, 1, 'DRINK'),
(3, 'Trà Nguyên Chất & Trà Pha Vị', 'tra-nguyen-chat-pha-vi', 'Thưởng thức cốt trà mộc thanh khiết tuyển chọn từ những đồi trà danh tiếng và các biến tấu pha vị mộc mạc.', 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?w=800&auto=format&fit=crop&q=80', 3, 1, 'DRINK'),
(4, 'Trà Macchiato & Kem Cheese', 'tra-macchiato-kem-cheese', 'Lớp kem sữa phô mai Anchor bồng bềnh béo mặn sánh mịn kết hợp nền trà hảo hạng thơm mát.', 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?w=800&auto=format&fit=crop&q=80', 4, 1, 'DRINK'),
(5, 'Sữa Tươi & Đồ Uống Sữa', 'sua-tuoi-do-uong-sua', 'Sữa tươi thanh trùng Đà Lạt nguyên chất 100% béo ngậy tự nhiên kết hợp các nguyên liệu thượng hạng.', 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80', 5, 1, 'DRINK'),
(6, 'Matcha & Đồ Uống Cacao', 'matcha-cacao', 'Nghệ thuật pha chế bột trà xanh Uji Nhật Bản và cacao nguyên chất thơm lừng nồng nàn.', 'https://images.unsplash.com/photo-1536256263959-770b48d82b0a?w=800&auto=format&fit=crop&q=80', 6, 1, 'DRINK'),
(7, 'Frappe & Đồ Uống Đá Xay', 'frappe-da-xay', 'Thức uống đá xay tuyết sánh mịn mát lạnh, phủ kem whipping béo ngậy bồng bềnh phong cách hiện đại.', 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=800&auto=format&fit=crop&q=80', 7, 1, 'DRINK'),
(8, 'Nước Ép Trái Cây', 'nuoc-ep-trai-cay', '100% nước ép nguyên chất từ hoa quả tươi hữu cơ, không thêm đường hóa học, thanh lọc cơ thể.', 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=800&auto=format&fit=crop&q=80', 8, 1, 'DRINK'),
(9, 'Soda & Đồ Uống Có Gas', 'soda-do-uong-co-gas', 'Soda bọt ga sảng khoái kết hợp siro trái cây nhập khẩu và lá bạc hà mát lạnh xua tan nắng hè.', 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=800&auto=format&fit=crop&q=80', 9, 1, 'DRINK'),
(10, 'Nước Chanh & Đồ Uống Giải Khát', 'nuoc-chanh-giai-khat', 'Các món nước giải khát dân dã mộc mạc từ chanh tươi, tắc, mơ, sấu, dừa xiêm tự nhiên mát ruột.', 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800&auto=format&fit=crop&q=80', 10, 1, 'DRINK'),
(11, 'Cà Phê & Đồ Uống Bổ Sung', 'ca-phe-do-uong-bo-sung', 'Hạt cà phê Robusta Buôn Ma Thuột & Arabica Cầu Đất phối trộn tinh tế, đánh thức mọi nguồn cảm hứng.', 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800&auto=format&fit=crop&q=80', 11, 1, 'DRINK'),
(12, 'Trà Sữa Oolong & Rang', 'tra-sua-oolong-rang', 'Hậu vị sâu lắng, thơm nồng khói gỗ và trà ô long thượng hạng từ cao nguyên.', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=800&auto=format&fit=crop&q=80', 12, 1, 'DRINK'),
(13, 'Cá Viên & Các Loại Viên Chiên', 'vien-chien', 'Các loại viên chiên vàng ruộm giòn rụm: cá viên, bò viên, mực viên, thanh cua chấm tương đen & sốt bơ trứng.', 'https://images.unsplash.com/photo-1529042410759-befb1204b468?w=800&auto=format&fit=crop&q=80', 5, 1, 'FOOD'),
(14, 'Gà & Các Món Chân Gà', 'ga-chan-ga', 'Chân gà sốt Thái rút xương giòn sần sật, sả tắc thơm lừng, cánh gà chiên mắm và gà lắc phô mai đậm đà.', 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=800&auto=format&fit=crop&q=80', 6, 1, 'FOOD'),
(15, 'Khoai Tây & Các Món Từ Khoai', 'khoai-tay-khoai-lang', 'Khoai tây chiên giòn rụm lắc phô mai, rong biển, BBQ, khoai lang kén béo bùi chuẩn vị ăn vặt tuổi thơ.', 'https://images.unsplash.com/photo-1576107232684-1279f3908594?w=800&auto=format&fit=crop&q=80', 7, 1, 'FOOD'),
(16, 'Phô Mai, Xúc Xích & Đồ Chiên', 'pho-mai-xuc-xich-do-chien', 'Phô mai que kéo sợi ngập tràn, xúc xích lốc xoáy, nem chua rán phố cổ và há cảo chiên giòn tan.', 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=800&auto=format&fit=crop&q=80', 8, 1, 'FOOD'),
(17, 'Bánh Tráng & Các Món Trộn', 'banh-trang-mon-tron', 'Bánh tráng trộn bò khô sả tế cay nồng, bánh tráng nướng Đà Lạt giòn rụm, bánh tráng cuốn sốt me bơ trứng béo ngậy.', 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=800&auto=format&fit=crop&q=80', 9, 1, 'FOOD'),
(18, 'Trứng Chén & Món Trứng Nướng', 'trung-chen-mon-trung', 'Trứng chén nướng mỡ hành phô mai kéo sợi thơm phức, cút lộn xào me chua ngọt đậm đà cuốn hút.', 'https://images.unsplash.com/photo-1525351484163-7529414344d8?w=800&auto=format&fit=crop&q=80', 10, 1, 'FOOD'),
(19, 'Mì & Các Món Cay 7 Cấp Độ', 'mi-mon-cay', 'Mì cay Hàn Quốc 7 cấp độ bò Mỹ hải sản cay xuýt xoa, mì trộn xúc xích phô mai trứng lòng đào nóng hổi.', 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=800&auto=format&fit=crop&q=80', 11, 1, 'FOOD'),
(20, 'Cơm Chiên & Món Ăn No', 'com-mon-no', 'Cơm chiên kim chi bò Mỹ hạt cơm tơi giòn, cơm chiên hải sản hạt vàng ươm, kimbap chiên giòn ấm bụng.', 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=800&auto=format&fit=crop&q=80', 12, 1, 'FOOD'),
(21, 'Nội Tạng Nướng & Xiên Nướng', 'noi-tang-mon-nuong', 'Lòng nướng sa tế đậm đà than hồng, dồi sụn nướng giòn sần sật, sụn gà rang muối và xiên que nướng cay.', 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&auto=format&fit=crop&q=80', 13, 1, 'FOOD'),
(22, 'Đồ Ăn Vặt Bổ Sung', 'an-vat-bo-sung', 'Bắp xào bơ tép thơm nức mũi, bánh gạo tokbokki cay ngọt phô mai, khô gà lá chanh cay xé nhâm nhi cực đã.', 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=800&auto=format&fit=crop&q=80', 14, 1, 'FOOD'),
(23, 'Combo Thức Ăn & Nước Uống', 'combo-an-uong', 'Combo kết hợp tuyệt hảo giữa trà sữa mát lạnh và các món ăn vặt nóng giòn với mức giá siêu ưu đãi.', 'https://images.unsplash.com/photo-1544025162-d76694265947?w=800&auto=format&fit=crop&q=80', 15, 1, 'COMBO');

-- 3. THỰC ĐƠN ĐỒ UỐNG, ĐỒ ĂN VẶT & COMBO (213 MÓN)
INSERT IGNORE INTO `Products` (`Id`, `CategoryId`, `Name`, `Slug`, `Description`, `BasePrice`, `ImageUrl`, `ImagePlaceholder`, `IsBestSeller`, `IsNew`, `IsActive`, `StockStatus`, `ProductType`, `SpicyLevel`, `AllowSpicyCustomization`, `AllowSauceCustomization`, `DefaultSauce`, `PortionDescription`) VALUES
(1, 1, 'Trà sữa truyền thống', 'tra-sua-truyen-thong', 'Cốt hồng trà hảo hạng hòa quyện sữa tươi thanh trùng chuẩn vị nguyên bản.', 40000, '/images/products/tra-sua-truyen-thong.png', '{{DATA:IMAGE:IMAGE_214}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(2, 1, 'Trà sữa trân châu đen', 'tra-sua-tran-chau-den', 'Trà sữa truyền thống đậm vị kết hợp trân châu đen dai giòn sần sật nấu mật mía.', 45000, '/images/products/tra-sua-tran-chau-den.png', '{{DATA:IMAGE:IMAGE_215}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(3, 1, 'Trà sữa trân châu trắng', 'tra-sua-tran-chau-trang', 'Trà sữa thơm béo kèm trân châu 3Q trắng ngọc trai giòn tan thanh nhiệt.', 45000, '/images/products/tra-sua-tran-chau-trang.png', '{{DATA:IMAGE:IMAGE_213}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(4, 1, 'Trà sữa trân châu hoàng kim', 'tra-sua-tran-chau-hoang-kim', 'Trân châu hoàng kim nấu đường nâu sánh óng, thơm dẻo đặc trưng của MilkyVerse.', 48000, '/images/products/tra-sua-tran-chau-hoang-kim.png', '{{DATA:IMAGE:IMAGE_212}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(5, 1, 'Trà sữa đường đen', 'tra-sua-duong-den', 'Vị ngọt dịu thơm nồng của mật mía đường đen cô đặc thủ công.', 45000, '/images/products/tra-sua-duong-den.png', '{{DATA:IMAGE:IMAGE_210}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(6, 1, 'Trà sữa trân châu đường đen', 'tra-sua-tran-chau-duong-den', 'Sự kết hợp kinh điển giữa sữa trà đậm đà và dòng trân châu đường đen nóng dẻo.', 50000, '/images/products/tra-sua-tran-chau-duong-den.png', '{{DATA:IMAGE:IMAGE_211}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(7, 1, 'Trà sữa khoai môn', 'tra-sua-khoai-mon', 'Vị khoai môn bùi béo tự nhiên, màu tím pastel ngọt ngào quyến rũ.', 48000, '/images/products/tra-sua-khoai-mon.png', '{{DATA:IMAGE:IMAGE_208}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(8, 1, 'Trà sữa matcha', 'tra-sua-matcha', 'Bột trà xanh Uji Nhật Bản nguyên chất thơm thanh mát, cân bằng vị chát nhẹ.', 48000, '/images/products/tra-sua-matcha.png', '{{DATA:IMAGE:IMAGE_209}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(9, 1, 'Trà sữa socola', 'tra-sua-socola', 'Socola đen nguyên chất đắng nhẹ hòa quyện cốt sữa ngọt ngào sánh mịn.', 48000, '/images/products/tra-sua-socola.png', '{{DATA:IMAGE:IMAGE_207}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(10, 1, 'Trà sữa cacao', 'tra-sua-cacao', 'Cacao Bến Tre nguyên chất thơm lừng nồng nàn, đậm đà vị truyền thống.', 48000, '/images/products/tra-sua-cacao.png', '{{DATA:IMAGE:IMAGE_206}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(11, 1, 'Trà sữa dâu', 'tra-sua-dau', 'Hương dâu tây Đà Lạt tươi mới hòa tan trong cốt trà sữa thơm mát.', 48000, '/images/products/tra-sua-dau.png', '{{DATA:IMAGE:IMAGE_204}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(12, 1, 'Trà sữa caramel', 'tra-sua-caramel', 'Sốt caramel nấu thủ công thơm ngậy mùi bơ đường cháy cuốn hút.', 48000, '/images/products/tra-sua-caramel.png', '{{DATA:IMAGE:IMAGE_205}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(13, 1, 'Trà sữa bạc hà', 'tra-sua-bac-ha', 'Vị the mát sảng khoái của lá bạc hà bừng tỉnh mọi giác quan.', 45000, '/images/products/tra-sua-bac-ha.png', '{{DATA:IMAGE:IMAGE_203}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(14, 1, 'Trà sữa hạnh nhân', 'tra-sua-hanh-nhan', 'Hạnh nhân nướng thơm bùi đặc trưng phong cách phương Tây.', 48000, '/images/products/tra-sua-hanh-nhan.png', '{{DATA:IMAGE:IMAGE_202}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(15, 1, 'Trà sữa Thái xanh', 'tra-sua-thai-xanh', 'Lá trà Thái xanh thơm mát, màu xanh ngọc bích bắt mắt giải nhiệt sảng khoái.', 42000, '/images/products/tra-sua-thai-xanh.png', '{{DATA:IMAGE:IMAGE_200}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(16, 1, 'Trà sữa Thái đỏ', 'tra-sua-thai-do', 'Trà Thái đỏ truyền thống thơm nồng thảo mộc, vị ngọt béo đậm sâu.', 42000, '/images/products/tra-sua-thai-do.png', '{{DATA:IMAGE:IMAGE_201}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(17, 1, 'Trà sữa Oreo', 'tra-sua-oreo', 'Trà sữa béo ngậy rắc vụn bánh quy Oreo giòn rụm thơm ngon khó cưỡng.', 52000, '/images/products/tra-sua-oreo.png', '{{DATA:IMAGE:IMAGE_191}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(18, 1, 'Trà sữa tiramisu', 'tra-sua-tiramisu', 'Hương vị bánh Tiramisu trứ danh nước Ý hòa quyện lớp kem mascarpone béo ngậy.', 55000, '/images/products/tra-sua-tiramisu.png', '{{DATA:IMAGE:IMAGE_199}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(19, 1, 'Trà sữa kem cheese', 'tra-sua-kem-cheese', 'Lớp cheese foam bồng bềnh béo mặn phủ trên nền trà sữa truyền thống.', 52000, '/images/products/tra-sua-kem-cheese.png', '{{DATA:IMAGE:IMAGE_197}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(20, 1, 'Trà sữa kem trứng', 'tra-sua-kem-trung', 'Kem trứng vàng óng nướng khò mặt thơm lừng béo ngậy ngọt ngào.', 52000, '/images/products/tra-sua-kem-trung.png', '{{DATA:IMAGE:IMAGE_198}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(21, 1, 'Trà sữa kem muối', 'tra-sua-kem-muoi', 'Lớp kem muối biển sánh mịn đậm vị mặn ngọt hài hòa độc đáo.', 52000, '/images/products/tra-sua-kem-muoi.png', '{{DATA:IMAGE:IMAGE_196}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(22, 1, 'Trà sữa pudding', 'tra-sua-pudding', 'Pudding trứng tươi mềm mịn tan ngay đầu lưỡi kết hợp trà sữa êm dịu.', 48000, '/images/products/tra-sua-pudding.png', '{{DATA:IMAGE:IMAGE_195}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(23, 1, 'Trà sữa flan', 'tra-sua-flan', 'Bánh flan caramen béo ngậy mềm mượt nguyên chiếc thả trong ly trà sữa.', 50000, '/images/products/tra-sua-flan.png', '{{DATA:IMAGE:IMAGE_194}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(24, 1, 'Trà sữa thạch trái cây', 'tra-sua-thach-trai-cay', 'Thạch trái cây cầu vồng giòn dai thanh mát giải nhiệt mùa hè.', 46000, '/images/products/tra-sua-thach-trai-cay.png', '{{DATA:IMAGE:IMAGE_193}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(25, 1, 'Trà sữa nhiều topping', 'tra-sua-nhieu-topping', 'Bữa tiệc topping thịnh soạn: trân châu đen, thạch 3Q, pudding trứng và sương sáo.', 58000, '/images/products/tra-sua-nhieu-topping.png', '{{DATA:IMAGE:IMAGE_192}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(26, 2, 'Trà đào cam sả', 'tra-dao-cam-sa', 'Thức uống quốc dân: Đào miếng giòn rụm, cam vàng mọng nước và hương sả ấm nồng.', 45000, '/images/products/tra-dao-cam-sa.png', '{{DATA:IMAGE:IMAGE_190}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(27, 2, 'Trà vải', 'tra-vai', 'Hương vải thiều ngọt ngào thanh khiết kết hợp nền lục trà lài thanh tao.', 45000, '/images/products/tra-vai.png', '{{DATA:IMAGE:IMAGE_188}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(28, 2, 'Trà chanh dây', 'tra-chanh-day', 'Vị chua ngọt thanh thoát của chanh dây tươi nguyên hạt bừng tỉnh năng lượng.', 42000, '/images/products/tra-chanh-day.png', '{{DATA:IMAGE:IMAGE_189}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(29, 2, 'Trà dâu tây', 'tra-dau-tay', 'Dâu tây tươi ngào đường thơm phức, màu đỏ hồng rực rỡ bắt mắt.', 48000, '/images/products/tra-dau-tay.png', '{{DATA:IMAGE:IMAGE_187}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(30, 2, 'Trà xoài', 'tra-xoai', 'Xoài cát chín mọng ngọt thơm nhiệt đới hòa cùng trà xanh thanh mát.', 45000, '/images/products/tra-xoai.png', '{{DATA:IMAGE:IMAGE_186}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(31, 2, 'Trà tắc', 'tra-tac', 'Trà tắc truyền thống chua chua ngọt ngọt, giải khát tức thì ngày nắng nóng.', 35000, '/images/products/tra-tac.png', '{{DATA:IMAGE:IMAGE_183}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(32, 2, 'Trà cam chanh', 'tra-cam-chanh', 'Sự kết hợp vitamin C dồi dào từ cam vàng và chanh tươi mát lành.', 42000, '/images/products/tra-cam-chanh.png', '{{DATA:IMAGE:IMAGE_185}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(33, 2, 'Trà dưa hấu', 'tra-dua-hau', 'Nước ép dưa hấu đỏ mọng ngọt mát tự nhiên pha trên nền lục trà.', 42000, '/images/products/tra-dua-hau.png', '{{DATA:IMAGE:IMAGE_182}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(34, 2, 'Trà ổi hồng', 'tra-oi-hong', 'Ổi hồng xá lị thơm lừng hương hoa, vị ngọt thanh lưu luyến khó quên.', 46000, '/images/products/tra-oi-hong.png', '{{DATA:IMAGE:IMAGE_184}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(35, 2, 'Trà dứa', 'tra-dua', 'Dứa nhiệt đới thơm ngọt dịu kết hợp trà xanh mát rượi sảng khoái.', 42000, '/images/products/tra-dua.png', '{{DATA:IMAGE:IMAGE_181}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(36, 2, 'Trà kiwi', 'tra-kiwi', 'Kiwi xanh nhập khẩu mọng nước, vị chua thanh giàu dưỡng chất và chất xơ.', 48000, '/images/products/tra-kiwi.png', '{{DATA:IMAGE:IMAGE_180}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(37, 2, 'Trà táo xanh', 'tra-tao-xanh', 'Táo xanh giòn ngọt thanh tao, hương vị dịu nhẹ êm ái.', 45000, '/images/products/tra-tao-xanh.png', '{{DATA:IMAGE:IMAGE_179}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(38, 2, 'Trà nho', 'tra-nho', 'Nho tím mọng nước, vị ngọt dịu và màu sắc bắt mắt thanh lịch.', 46000, '/images/products/tra-nho.png', '{{DATA:IMAGE:IMAGE_178}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(39, 2, 'Trà dâu tằm', 'tra-dau-tam', 'Dâu tằm Đà Lạt chua ngọt đậm đà, giàu chất chống oxy hóa tự nhiên.', 45000, '/images/products/tra-dau-tam.png', '{{DATA:IMAGE:IMAGE_176}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(40, 2, 'Trà chanh mật ong', 'tra-chanh-mat-ong-trai-cay', 'Mật ong hoa rừng nguyên chất kết hợp nước cốt chanh tươi ấm áp dịu cổ họng.', 40000, '/images/products/tra-chanh-mat-ong-trai-cay.png', '{{DATA:IMAGE:IMAGE_177}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(41, 2, 'Trà chanh dây cam', 'tra-chanh-day-cam', 'Bản hòa tấu cam vàng tươi và chanh dây chua ngọt tươi mát.', 45000, '/images/products/tra-chanh-day-cam.png', '{{DATA:IMAGE:IMAGE_175}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(42, 2, 'Trà nhiệt đới thập cẩm', 'tra-nhiet-doi-thap-cam', 'Ngập tràn các lát trái cây tươi: cam, dưa hấu, táo, dâu tây và chanh dây.', 52000, '/images/products/tra-nhiet-doi-thap-cam.png', '{{DATA:IMAGE:IMAGE_174}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(43, 2, 'Trà trái cây nhiệt đới', 'tra-trai-cay-nhiet-doi', 'Trái cây tuyển chọn tươi mới mỗi ngày trên nền trà ô long thanh nhã.', 50000, '/images/products/tra-trai-cay-nhiet-doi.png', '{{DATA:IMAGE:IMAGE_173}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(44, 2, 'Trà mãng cầu', 'tra-mang-cau', 'Mãng cầu xiêm chua ngọt dẻo thơm, món hot trend tươi mát khó chối từ.', 48000, '/images/products/tra-mang-cau.png', '{{DATA:IMAGE:IMAGE_171}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(45, 2, 'Trà mận', 'tra-man', 'Mận Hậu ngâm chua ngọt đậm đà phong vị núi rừng Tây Bắc.', 45000, '/images/products/tra-man.png', '{{DATA:IMAGE:IMAGE_172}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(46, 2, 'Trà dưa lưới', 'tra-dua-luoi', 'Dưa lưới hoàng kim thơm dịu, ngọt lành thanh mát giải nhiệt ngày hè.', 46000, '/images/products/tra-dua-luoi.png', '{{DATA:IMAGE:IMAGE_170}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(47, 3, 'Trà xanh', 'tra-xanh-nguyen-chat', 'Lục trà thái nguyên xanh trong thanh khiết, tiền chát dịu hậu ngọt sâu.', 30000, '/images/products/tra-xanh.png', '{{DATA:IMAGE:IMAGE_169}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(48, 3, 'Trà đen', 'tra-den-nguyen-chat', 'Hồng trà ủ men toàn phần màu hổ phách đậm đà hương hoa cỏ khô.', 30000, '/images/products/tra-den.png', '{{DATA:IMAGE:IMAGE_168}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(49, 3, 'Trà ô long', 'tra-o-long-nguyen-chat', 'Trà ô long cao nguyên thơm hương hoa mộc, vị trà đằm thắm tao nhã.', 32000, '/images/products/tra-o-long.png', '{{DATA:IMAGE:IMAGE_166}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(50, 3, 'Trà lài', 'tra-lai-nguyen-chat', 'Lục trà ướp hoa nhài tự nhiên thơm ngát thanh tao thư giãn tinh thần.', 30000, '/images/products/tra-lai.png', '{{DATA:IMAGE:IMAGE_167}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(51, 3, 'Hồng trà', 'hong-tra-nguyen-chat', 'Cốt hồng trà nguyên bản đậm vị thích hợp thưởng thức mộc hoặc thêm đá.', 30000, '/images/products/hong-tra.png', '{{DATA:IMAGE:IMAGE_165}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(52, 3, 'Lục trà', 'luc-tra-nguyen-chat', 'Lục trà non thơm hương cốm, vị thanh mát dễ chịu.', 30000, '/images/products/luc-tra.png', '{{DATA:IMAGE:IMAGE_164}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(53, 3, 'Trà nhài mật ong', 'tra-nhai-mat-ong', 'Hương hoa lài quyện mật ong rừng ngọt thanh tao nhã.', 38000, '/images/products/tra-nhai-mat-ong.png', '{{DATA:IMAGE:IMAGE_163}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(54, 3, 'Trà chanh', 'tra-chanh-pho-co', 'Trà chanh phố cổ truyền thống đậm đà chua ngọt giải khát dân dã.', 32000, '/images/products/tra-chanh.png', '{{DATA:IMAGE:IMAGE_162}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(55, 3, 'Trà chanh mật ong', 'tra-chanh-mat-ong-pha-vi', 'Nước cốt chanh tươi hòa mật ong hoa cà phê thanh khiết.', 38000, '/images/products/tra-chanh-mat-ong.png', '{{DATA:IMAGE:IMAGE_161}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(56, 3, 'Trà gừng mật ong', 'tra-gung-mat-ong', 'Gừng tươi đập dập thơm cay ấm nồng kết hợp mật ong tốt cho sức khỏe.', 38000, '/images/products/tra-gung-mat-ong.png', '{{DATA:IMAGE:IMAGE_160}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(57, 3, 'Trà quất mật ong', 'tra-quat-mat-ong', 'Quất tươi mọng nước thơm tinh dầu hòa cùng mật ong dịu dàng.', 38000, '/images/products/tra-quat-mat-ong.png', '{{DATA:IMAGE:IMAGE_159}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(58, 3, 'Trà vải lài', 'tra-vai-lai', 'Lục trà lài êm dịu kết hợp hương vải thiều ngọt ngào thanh lịch.', 42000, '/images/products/tra-vai-lai.png', '{{DATA:IMAGE:IMAGE_158}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(59, 3, 'Trà ô long đào', 'tra-o-long-dao', 'Trà ô long nướng thơm hương kết hợp đào tươi mọng nước.', 42000, '/images/products/tra-o-long-dao.png', '{{DATA:IMAGE:IMAGE_156}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(60, 3, 'Trà ô long dâu', 'tra-o-long-dau', 'Sự gặp gỡ giữa trà ô long đằm thắm và dâu tây ngọt ngào.', 42000, '/images/products/tra-o-long-dau.png', '{{DATA:IMAGE:IMAGE_157}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(61, 3, 'Trà xanh cam', 'tra-xanh-cam', 'Lục trà thanh mát phối tép cam sành tươi nguyên chất.', 40000, '/images/products/tra-xanh-cam.png', '{{DATA:IMAGE:IMAGE_153}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(62, 3, 'Trà lài tắc', 'tra-lai-tac', 'Hương thơm hoa lài điểm xuyết vị chua thanh sảng khoái của tắc tươi.', 38000, '/images/products/tra-lai-tac.png', '{{DATA:IMAGE:IMAGE_155}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(63, 3, 'Trà atiso đỏ', 'tra-atiso-do', 'Trà hoa Hibiscus màu đỏ ruby rực rỡ, vị chua thanh tự nhiên đẹp da.', 40000, '/images/products/tra-atiso-do.png', '{{DATA:IMAGE:IMAGE_154}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(64, 4, 'Trà xanh macchiato', 'tra-xanh-macchiato', 'Lục trà thanh mát phủ lớp kem macchiato trắng muốt sánh mịn như tuyết.', 48000, '/images/products/tra-xanh-macchiato.png', '{{DATA:IMAGE:IMAGE_151}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(65, 4, 'Trà ô long kem cheese', 'tra-o-long-kem-cheese', 'Trà ô long thơm đậm vị khói kết hợp cheese foam phô mai béo mặn tuyệt đỉnh.', 52000, '/images/products/tra-o-long-kem-cheese.png', '{{DATA:IMAGE:IMAGE_152}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(66, 4, 'Hồng trà kem muối', 'hong-tra-kem-muoi', 'Hồng trà Ceylon đậm đà nâng niu bởi lớp bọt kem muối biển mặn mà quyến rũ.', 50000, '/images/products/hong-tra-kem-muoi.png', '{{DATA:IMAGE:IMAGE_150}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(67, 4, 'Trà lài kem cheese', 'tra-lai-kem-cheese', 'Hoa lài thơm ngát dịu dàng hòa trong lớp kem phô mai béo ngậy mượt mà.', 50000, '/images/products/tra-lai-kem-cheese.png', '{{DATA:IMAGE:IMAGE_149}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(68, 4, 'Trà đào kem cheese', 'tra-dao-kem-cheese', 'Hương đào ngọt thơm thanh thoát kết hợp kem phô mai thơm ngậy ngất ngây.', 52000, '/images/products/tra-dao-kem-cheese.png', '{{DATA:IMAGE:IMAGE_148}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(69, 4, 'Trà dâu kem cheese', 'tra-dau-kem-cheese', 'Vị chua ngọt của dâu tây đỏ mọng hòa quyện lớp kem béo mặn đỉnh cao.', 52000, '/images/products/tra-dau-kem-cheese.png', '{{DATA:IMAGE:IMAGE_146}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(70, 4, 'Trà xoài kem cheese', 'tra-xoai-kem-cheese', 'Xoài chín vàng ươm nhiệt đới cùng kem cheese béo mặn bồng bềnh.', 52000, '/images/products/tra-xoai-kem-cheese.png', '{{DATA:IMAGE:IMAGE_147}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(71, 4, 'Trà sữa macchiato', 'tra-sua-macchiato', 'Trà sữa truyền thống nhân đôi độ béo ngậy với lớp kem macchiato đặc chế.', 52000, '/images/products/tra-sua-macchiato.png', '{{DATA:IMAGE:IMAGE_145}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(72, 4, 'Trà đen kem trứng', 'tra-den-kem-trung', 'Nền trà đen đậm vị nâng đỡ lớp kem trứng vàng nướng cháy thơm phức.', 52000, '/images/products/tra-den-kem-trung.png', '{{DATA:IMAGE:IMAGE_144}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(73, 4, 'Trà ô long kem muối', 'tra-o-long-kem-muoi', 'Ô long cao nguyên thượng hạng hòa quyện kem muối biển tinh khiết.', 52000, '/images/products/tra-o-long-kem-muoi.png', '{{DATA:IMAGE:IMAGE_143}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(74, 5, 'Sữa tươi trân châu đường đen', 'sua-tuoi-tran-chau-duong-den', 'Món ''hot trend'' vượt thời gian: Sữa tươi thanh trùng lạnh cùng trân châu đường đen dẻo nóng.', 48000, '/images/products/sua-tuoi-tran-chau-duong-den.png', '{{DATA:IMAGE:IMAGE_141}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(75, 5, 'Sữa tươi đường nâu', 'sua-tuoi-duong-nau', 'Vân đường nâu hổ phách quệt thành ly ôm lấy dòng sữa tươi thanh mát béo ngậy.', 45000, '/images/products/sua-tuoi-duong-nau.png', '{{DATA:IMAGE:IMAGE_140}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(76, 5, 'Sữa tươi matcha', 'sua-tuoi-matcha', 'Matcha Uji xanh mướt phân tầng hoàn hảo trên nền sữa tươi trắng ngần.', 48000, '/images/products/sua-tuoi-matcha.png', '{{DATA:IMAGE:IMAGE_139}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(77, 5, 'Sữa tươi socola', 'sua-tuoi-socola', 'Sốt socola đen sánh đậm hòa vào sữa tươi béo thơm ngọt lịm tim.', 48000, '/images/products/sua-tuoi-socola.png', '{{DATA:IMAGE:IMAGE_138}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(78, 5, 'Sữa tươi dâu', 'sua-tuoi-dau', 'Mứt dâu tây tươi ngào đường sánh mịn kết hợp sữa tươi thanh trùng.', 48000, '/images/products/sua-tuoi-dau.png', '{{DATA:IMAGE:IMAGE_137}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(79, 5, 'Sữa tươi khoai môn', 'sua-tuoi-khoai-mon', 'Khoai môn nghiền dẻo bùi béo tự nhiên hòa trong dòng sữa thơm ngon.', 48000, '/images/products/sua-tuoi-khoai-mon.png', '{{DATA:IMAGE:IMAGE_136}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(80, 5, 'Sữa tươi kem cheese', 'sua-tuoi-kem-cheese', 'Sữa tươi mát lạnh phủ lớp kem phô mai béo mặn sánh mịn bồng bềnh.', 52000, '/images/products/sua-tuoi-kem-cheese.png', '{{DATA:IMAGE:IMAGE_135}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(81, 5, 'Sữa tươi trân châu trắng', 'sua-tuoi-tran-chau-trang', 'Sữa tươi béo ngọt thanh tao cùng trân châu ngọc trai trắng giòn sần sật.', 48000, '/images/products/sua-tuoi-tran-chau-trang.png', '{{DATA:IMAGE:IMAGE_134}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(82, 5, 'Sữa tươi cacao', 'sua-tuoi-cacao', 'Cacao nguyên chất hòa cùng sữa tươi tạo hương vị ngọt đắng quyến rũ.', 48000, '/images/products/sua-tuoi-cacao.png', '{{DATA:IMAGE:IMAGE_133}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(83, 5, 'Sữa tươi caramel', 'sua-tuoi-caramel', 'Caramel nấu bơ đường thơm nồng hòa tan trong sữa tươi mát lành.', 48000, '/images/products/sua-tuoi-caramel.png', '{{DATA:IMAGE:IMAGE_132}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(84, 5, 'Sữa tươi mật ong', 'sua-tuoi-mat-ong', 'Vị ngọt thanh khiết của mật ong hoa rừng nguyên chất và sữa tươi dinh dưỡng.', 42000, '/images/products/sua-tuoi-mat-ong.png', '{{DATA:IMAGE:IMAGE_131}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(85, 6, 'Matcha latte', 'matcha-latte', 'Matcha Uji cao cấp đánh bọt mịn màng cùng sữa tươi thanh trùng nóng/đá.', 48000, '/images/products/matcha-latte.png', '{{DATA:IMAGE:IMAGE_130}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(86, 6, 'Matcha latte trân châu', 'matcha-latte-tran-chau', 'Matcha latte thơm thanh kết hợp trân châu hoàng kim dẻo ngọt đậm đà.', 52000, '/images/products/matcha-latte-tran-chau.png', '{{DATA:IMAGE:IMAGE_129}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(87, 6, 'Matcha latte kem cheese', 'matcha-latte-kem-cheese', 'Vị chát nhẹ của matcha hòa quyện cùng lớp kem phô mai béo ngậy mặn mòi.', 55000, '/images/products/matcha-latte-kem-cheese.png', '{{DATA:IMAGE:IMAGE_128}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(88, 6, 'Matcha latte đậu đỏ', 'matcha-latte-dau-do', 'Sự kết hợp chuẩn vị Nhật: Matcha thanh mát và hạt đậu đỏ bùi ngọt dẻo thơm.', 55000, '/images/products/matcha-latte-dau-do.png', '{{DATA:IMAGE:IMAGE_125}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(89, 6, 'Matcha dâu', 'matcha-dau', 'Hai tầng màu xanh - đỏ bắt mắt, vị dâu tây ngọt ngào cân bằng vị chát matcha.', 52000, '/images/products/matcha-dau.png', '{{DATA:IMAGE:IMAGE_126}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(90, 6, 'Matcha dừa', 'matcha-dua', 'Matcha Nhật Bản thơm dịu kết hợp nước cốt dừa Bến Tre béo bùi thanh mát.', 52000, '/images/products/matcha-dua.png', '{{DATA:IMAGE:IMAGE_127}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(91, 6, 'Matcha đá xay', 'matcha-da-xay-cacao', 'Matcha xay nhuyễn cùng đá tuyết và sữa, phủ ngọn kem tươi whipping cream mịn màng.', 55000, '/images/products/matcha-da-xay.png', '{{DATA:IMAGE:IMAGE_123}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(92, 6, 'Cacao sữa đá', 'cacao-sua-da', 'Cacao nguyên chất đậm đà sánh quyện cùng sữa đặc và đá mát lạnh.', 45000, '/images/products/cacao-sua-da.png', '{{DATA:IMAGE:IMAGE_124}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(93, 6, 'Cacao nóng', 'cacao-nong', 'Tách cacao nóng ấm lòng, thơm lừng hương socola xua tan ngày lạnh.', 42000, '/images/products/cacao-nong.png', '{{DATA:IMAGE:IMAGE_122}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(94, 6, 'Cacao kem cheese', 'cacao-kem-cheese', 'Cacao đậm đà sánh mịn phủ lớp kem béo mặn cheese foam khó cưỡng.', 52000, '/images/products/cacao-kem-cheese.png', '{{DATA:IMAGE:IMAGE_121}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(95, 6, 'Cacao đá xay', 'cacao-da-xay-matcha', 'Cacao xay đá tuyết mát lạnh sảng khoái phủ sốt socola và kem whipping.', 55000, '/images/products/cacao-da-xay.png', '{{DATA:IMAGE:IMAGE_120}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(96, 6, 'Socola sữa đá', 'socola-sua-da', 'Socola sữa ngọt ngào êm dịu, món khoái khẩu của tín đồ đồ ngọt.', 45000, '/images/products/socola-sua-da.png', '{{DATA:IMAGE:IMAGE_119}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(97, 6, 'Socola bạc hà', 'socola-bac-ha', 'Vị ngọt đắng của socola hòa cùng vị the mát sảng khoái của siro bạc hà.', 48000, '/images/products/socola-bac-ha.png', '{{DATA:IMAGE:IMAGE_118}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(98, 7, 'Matcha đá xay Frappe', 'matcha-da-xay-frappe', 'Matcha Uji Nhật xay nhuyễn mịn cùng sữa và đá tuyết, phủ kem whipping béo ngậy.', 55000, '/images/products/matcha-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_117}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(99, 7, 'Socola đá xay Frappe', 'socola-da-xay-frappe', 'Socola đen thượng hạng xay cùng đá tuyết mát lạnh ngập tràn năng lượng.', 55000, '/images/products/socola-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_116}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(100, 7, 'Cacao đá xay Frappe', 'cacao-da-xay-frappe', 'Hương cacao nồng nàn xay mịn sánh như kem tuyết mùa hè.', 55000, '/images/products/cacao-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_115}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(101, 7, 'Cookies and cream đá xay', 'cookies-and-cream-da-xay', 'Bánh quy cookies giòn rụm xay cùng sữa vani và phủ vụn bánh giòn tan.', 58000, '/images/products/cookies-and-cream-da-xay.png', '{{DATA:IMAGE:IMAGE_110}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(102, 7, 'Oreo đá xay Frappe', 'oreo-da-xay-frappe', 'Bánh Oreo đen kẹp kem xay nhuyễn cùng kem béo và sốt socola đậm đặc.', 58000, '/images/products/oreo-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_111}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(103, 7, 'Dâu đá xay Frappe', 'dau-da-xay-frappe', 'Dâu tây tươi chua ngọt xay tuyết mát lạnh, màu hồng phấn đáng yêu.', 55000, '/images/products/dau-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_114}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(104, 7, 'Xoài đá xay Frappe', 'xoai-da-xay-frappe', 'Xoài cát chín vàng ươm xay mát lạnh cùng sữa chua và đá tuyết sảng khoái.', 55000, '/images/products/xoai-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_113}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(105, 7, 'Việt quất đá xay Frappe', 'viet-quat-da-xay-frappe', 'Việt quất Bắc Mỹ mọng nước xay đá tuyết giàu chất chống lão hóa.', 58000, '/images/products/viet-quat-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_112}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(106, 7, 'Caramel đá xay Frappe', 'caramel-da-xay-frappe', 'Sốt caramel nấu thơm bơ xay cùng đá sữa ngọt ngào êm ái.', 55000, '/images/products/caramel-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_109}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(107, 7, 'Cà phê đá xay Frappe', 'ca-phe-da-xay-frappe', 'Cà phê Robusta Đắk Lắk đậm đà xay đá tuyết sảng khoái tỉnh táo cả ngày.', 52000, '/images/products/ca-phe-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_107}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(108, 7, 'Mocha đá xay Frappe', 'mocha-da-xay-frappe', 'Bản hòa tấu giữa cà phê espresso và socola đen xay mịn phủ kem bông tuyết.', 55000, '/images/products/mocha-da-xay-frappe.png', '{{DATA:IMAGE:IMAGE_108}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(109, 7, 'Frappuccino caramel', 'frappuccino-caramel', 'Cà phê frappuccino phong cách Ý đượm vị caramel béo ngậy và sốt kem vani.', 60000, '/images/products/frappuccino-caramel.png', '{{DATA:IMAGE:IMAGE_106}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(110, 7, 'Frappuccino socola', 'frappuccino-socola', 'Frappuccino socola thượng hạng rưới sốt fudge socola đậm đà.', 60000, '/images/products/frappuccino-socola.png', '{{DATA:IMAGE:IMAGE_105}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(111, 8, 'Nước ép cam', 'nuoc-ep-cam', 'Cam sành tươi vắt nguyên chất mọng nước dồi dào vitamin C tăng đề kháng.', 40000, '/images/products/nuoc-ep-cam.png', '{{DATA:IMAGE:IMAGE_102}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(112, 8, 'Nước ép dưa hấu', 'nuoc-ep-dua-hau', 'Dưa hấu đỏ ngọt mát tự nhiên giải nhiệt tức thì trong ngày oi bức.', 38000, '/images/products/nuoc-ep-dua-hau.png', '{{DATA:IMAGE:IMAGE_103}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(113, 8, 'Nước ép dứa', 'nuoc-ep-dua', 'Dứa chín thơm vàng ươm chua ngọt tự nhiên hỗ trợ tiêu hóa và giữ dáng.', 38000, '/images/products/nuoc-ep-dua.png', '{{DATA:IMAGE:IMAGE_104}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(114, 8, 'Nước ép táo', 'nuoc-ep-tao', 'Táo New Zealand ép nguyên chất ngọt thanh giòn mát tốt cho tim mạch.', 42000, '/images/products/nuoc-ep-tao.png', '{{DATA:IMAGE:IMAGE_101}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(115, 8, 'Nước ép cà rốt', 'nuoc-ep-ca-rot', 'Cà rốt tươi giàu beta-carotene sáng mắt và đẹp da mịn màng.', 38000, '/images/products/nuoc-ep-ca-rot.png', '{{DATA:IMAGE:IMAGE_99}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(116, 8, 'Nước ép ổi', 'nuoc-ep-oi', 'Ổi ruột hồng tươi ngon giàu vitamin C gấp 4 lần cam tươi.', 38000, '/images/products/nuoc-ep-oi.png', '{{DATA:IMAGE:IMAGE_100}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(117, 8, 'Nước ép dâu', 'nuoc-ep-dau', 'Dâu tây Đà Lạt ép nguyên quả màu đỏ thắm quyến rũ vị chua ngọt tao nhã.', 48000, '/images/products/nuoc-ep-dau.png', '{{DATA:IMAGE:IMAGE_94}}', 0, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(118, 8, 'Nước ép xoài', 'nuoc-ep-xoai', 'Xoài cát Hòa Lộc ép mịn ngọt đậm đà hương vị trái cây nhiệt đới.', 42000, '/images/products/nuoc-ep-xoai.png', '{{DATA:IMAGE:IMAGE_98}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(119, 8, 'Nước ép chanh dây', 'nuoc-ep-chanh-day', 'Chanh dây tươi lọc hạt chua ngọt thanh tao kích thích vị giác.', 38000, '/images/products/nuoc-ep-chanh-day.png', '{{DATA:IMAGE:IMAGE_97}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(120, 8, 'Nước ép cóc', 'nuoc-ep-coc', 'Cóc non chua giòn rụm ép nguyên chất điểm xuyết xíu muối ớt nhẹ.', 38000, '/images/products/nuoc-ep-coc.png', '{{DATA:IMAGE:IMAGE_96}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(121, 8, 'Nước ép thơm cà rốt', 'nuoc-ep-thom-ca-rot', 'Sự kết hợp hoàn hảo giữa vị ngọt thanh cà rốt và chua nhẹ của thơm.', 42000, '/images/products/nuoc-ep-thom-ca-rot.png', '{{DATA:IMAGE:IMAGE_95}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(122, 8, 'Nước ép cam cà rốt', 'nuoc-ep-cam-ca-rot', 'Bộ đôi cam vàng và cà rốt giàu vitamin bổ sung năng lượng tươi mới.', 42000, '/images/products/nuoc-ep-cam-ca-rot.png', '{{DATA:IMAGE:IMAGE_93}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(123, 8, 'Nước ép táo dứa', 'nuoc-ep-tao-dua', 'Táo ngọt dịu quyện dứa thơm chua thanh tạo hương vị thanh lọc tuyệt vời.', 45000, '/images/products/nuoc-ep-tao-dua.png', '{{DATA:IMAGE:IMAGE_92}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(124, 8, 'Nước ép dưa hấu dứa', 'nuoc-ep-dua-hau-dua', 'Dưa hấu ngọt nước phối dứa nhiệt đới giải nhiệt sảng khoái.', 42000, '/images/products/nuoc-ep-dua-hau-dua.png', '{{DATA:IMAGE:IMAGE_91}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(125, 8, 'Nước ép trái cây hỗn hợp', 'nuoc-ep-trai-cay-hon-hop', 'Công thức detox tổng hợp cam, táo, cà rốt và dứa tươi thanh lọc cơ thể.', 48000, '/images/products/nuoc-ep-trai-cay-hon-hop.png', '{{DATA:IMAGE:IMAGE_90}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(126, 9, 'Soda chanh', 'soda-chanh', 'Soda chanh tươi sủi bọt mát lạnh cổ điển giải nhiệt cực nhanh.', 35000, '/images/products/soda-chanh.png', '{{DATA:IMAGE:IMAGE_88}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(127, 9, 'Soda việt quất', 'soda-viet-quat', 'Màu tím biếc huyền ảo, vị việt quất ngọt thơm hòa cùng bọt ga sảng khoái.', 42000, '/images/products/soda-viet-quat.png', '{{DATA:IMAGE:IMAGE_89}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(128, 9, 'Soda dâu', 'soda-dau', 'Soda dâu tây đỏ tươi chua ngọt dịu dàng điểm xuyết lá bạc hà.', 40000, '/images/products/soda-dau.png', '{{DATA:IMAGE:IMAGE_86}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(129, 9, 'Soda đào', 'soda-dao', 'Hương đào thơm nức quyện cùng bọt ga sủi tăm kích thích vị giác.', 40000, '/images/products/soda-dao.png', '{{DATA:IMAGE:IMAGE_87}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(130, 9, 'Soda kiwi', 'soda-kiwi', 'Màu xanh ngọc bích từ kiwi tươi chua thanh mát rượi.', 42000, '/images/products/soda-kiwi.png', '{{DATA:IMAGE:IMAGE_83}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(131, 9, 'Soda chanh dây', 'soda-chanh-day', 'Chanh dây tươi chua ngọt hòa cùng soda bọt ga bừng tỉnh tức thì.', 38000, '/images/products/soda-chanh-day.png', '{{DATA:IMAGE:IMAGE_85}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(132, 9, 'Soda bạc hà', 'soda-bac-ha', 'Hương bạc hà xanh mát the the lạnh buốt cuốn hút mọi ánh nhìn.', 38000, '/images/products/soda-bac-ha.png', '{{DATA:IMAGE:IMAGE_84}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(133, 9, 'Soda cam', 'soda-cam', 'Cam vàng sủi bọt tràn đầy sức sống và vitamin C.', 38000, '/images/products/soda-cam.png', '{{DATA:IMAGE:IMAGE_82}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(134, 9, 'Soda táo xanh', 'soda-tao-xanh', 'Táo xanh giòn ngọt kết hợp soda ga tươi mát trẻ trung.', 40000, '/images/products/soda-tao-xanh.png', '{{DATA:IMAGE:IMAGE_80}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(135, 9, 'Soda nhiệt đới', 'soda-nhiet-doi', 'Hỗn hợp trái cây nhiệt đới thơm mát bùng nổ cùng bọt ga lấp lánh.', 45000, '/images/products/soda-nhiet-doi.png', '{{DATA:IMAGE:IMAGE_79}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(136, 9, 'Soda xoài', 'soda-xoai', 'Xoài chín vàng ngọt ngào kết hợp bọt ga mát lạnh sảng khoái.', 40000, '/images/products/soda-xoai.png', '{{DATA:IMAGE:IMAGE_81}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(137, 9, 'Soda vải', 'soda-vai', 'Hương vải ngọt dịu quý phái trong từng ngụm soda sủi tăm.', 42000, '/images/products/soda-vai.png', '{{DATA:IMAGE:IMAGE_78}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(138, 9, 'Soda dưa lưới', 'soda-dua-luoi', 'Dưa lưới thanh tao ngọt mát sảng khoái ngày hè.', 42000, '/images/products/soda-dua-luoi.png', '{{DATA:IMAGE:IMAGE_77}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(139, 9, 'Soda blue ocean', 'soda-blue-ocean', 'Sắc xanh đại dương sâu thẳm từ siro Blue Curacao cam đắng và soda sảng khoái.', 45000, '/images/products/soda-blue-ocean.png', '{{DATA:IMAGE:IMAGE_76}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(140, 10, 'Chanh tươi', 'chanh-tuoi-da-duong', 'Nước chanh tươi đá đường truyền thống thanh mát bình dị.', 28000, '/images/products/chanh-tuoi.png', '{{DATA:IMAGE:IMAGE_75}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(141, 10, 'Chanh mật ong', 'chanh-mat-ong-giai-khat', 'Chanh tươi kết hợp mật ong rừng nguyên chất ngọt thanh ấm áp.', 35000, '/images/products/chanh-mat-ong.png', '{{DATA:IMAGE:IMAGE_74}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(142, 10, 'Chanh dây', 'chanh-day-da-duong', 'Nước cốt chanh dây thơm lừng hạt giòn ngọt ngào giải khát.', 32000, '/images/products/chanh-day.png', '{{DATA:IMAGE:IMAGE_73}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(143, 10, 'Tắc mật ong', 'tac-mat-ong-giai-khat', 'Tắc thơm mùi tinh dầu quất hòa cùng mật ong hoa cà phê thanh ngọt.', 32000, '/images/products/tac-mat-ong.png', '{{DATA:IMAGE:IMAGE_72}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(144, 10, 'Tắc xí muội', 'tac-xi-muoi', 'Vị mặn ngọt chua cay hài hòa của xí muội Bắc ngâm tắc giải cảm thanh giọng.', 35000, '/images/products/tac-xi-muoi.png', '{{DATA:IMAGE:IMAGE_71}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(145, 10, 'Chanh muối', 'chanh-muoi-lau-nam', 'Chanh muối lâu năm ngâm mật đường, bù điện giải cực tốt sau khi vận động.', 32000, '/images/products/chanh-muoi.png', '{{DATA:IMAGE:IMAGE_69}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(146, 10, 'Chanh sả', 'chanh-sa-giai-nhiet', 'Chanh tươi thơm lừng hương sả đập dập the mát thanh lọc cơ thể.', 35000, '/images/products/chanh-sa.png', '{{DATA:IMAGE:IMAGE_68}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(147, 10, 'Nước mơ', 'nuoc-mo-chua-huong', 'Mơ ngâm chùa Hương chua ngọt đậm đà phong vị Hà thành xưa.', 32000, '/images/products/nuoc-mo.png', '{{DATA:IMAGE:IMAGE_70}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(148, 10, 'Nước sấu', 'nuoc-sau-ngam-gung', 'Quả sấu giòn sần sật ngâm gừng ớt chua cay ngọt dịu mát ruột.', 32000, '/images/products/nuoc-sau.png', '{{DATA:IMAGE:IMAGE_67}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(149, 10, 'Nước nha đam', 'nuoc-nha-dam-duong-phen', 'Thạch nha đam tươi giòn mát thanh nhiệt làm mát cơ thể tức thì.', 35000, '/images/products/nuoc-nha-dam.png', '{{DATA:IMAGE:IMAGE_66}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(150, 10, 'Nước dừa tươi', 'nuoc-dua-tuoi-ben-tre', 'Dừa xiêm Bến Tre ngọt nước thanh khiết nguyên quả tự nhiên.', 38000, '/images/products/nuoc-dua-tuoi.png', '{{DATA:IMAGE:IMAGE_65}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(151, 10, 'Nước dừa tắc', 'nuoc-dua-tac-sai-gon', 'Nước dừa xiêm ngọt mát thêm chút nước cốt tắc thơm dịu và cùi dừa non giòn.', 40000, '/images/products/nuoc-dua-tac.png', '{{DATA:IMAGE:IMAGE_64}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(152, 10, 'Nước ép chanh dây mật ong', 'nuoc-ep-chanh-day-mat-ong', 'Sự hòa quyện sánh mịn giữa chanh dây và mật ong hoa rừng nguyên chất.', 40000, '/images/products/nuoc-ep-chanh-day-mat-ong.png', '{{DATA:IMAGE:IMAGE_63}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(153, 11, 'Cà phê đen', 'ca-phe-den-da', 'Cà phê phin truyền thống đậm đà vị đắng nguyên bản và hậu vị ngọt sâu.', 28000, '/images/products/ca-phe-den.png', '{{DATA:IMAGE:IMAGE_62}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(154, 11, 'Cà phê sữa', 'ca-phe-sua-da-sai-gon', 'Cà phê sữa đá Sài Gòn thơm nồng, đậm đà vị ngọt béo của sữa đặc hòa cùng cà phê đậm.', 32000, '/images/products/ca-phe-sua.png', '{{DATA:IMAGE:IMAGE_61}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(155, 11, 'Bạc xỉu', 'bac-xiu-da-ngot-ngao', 'Nhiều sữa ít cà phê, béo ngậy ngọt ngào thích hợp cho người thích cà phê nhẹ nhàng.', 35000, '/images/products/bac-xiu.png', '{{DATA:IMAGE:IMAGE_57}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(156, 11, 'Cà phê muối', 'ca-phe-muoi-hue', 'Cà phê đậm vị nâng đỡ lớp kem muối béo ngậy mặn mà phong cách xứ Huế.', 38000, '/images/products/ca-phe-muoi.png', '{{DATA:IMAGE:IMAGE_60}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(157, 11, 'Latte', 'latte-art-y', 'Cà phê espresso Ý hòa cùng sữa nóng đánh bọt mịn màng nghệ thuật latte art.', 45000, '/images/products/latte.png', '{{DATA:IMAGE:IMAGE_59}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(158, 11, 'Cappuccino', 'cappuccino-y', 'Lớp bọt sữa dày xốp phủ bột quế cacao thơm nồng trên nền cà phê espresso.', 45000, '/images/products/cappuccino.png', '{{DATA:IMAGE:IMAGE_58}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(159, 11, 'Americano', 'americano-da', 'Espresso pha loãng với nước thanh khiết, thơm nồng dịu êm không gắt.', 35000, '/images/products/americano.png', '{{DATA:IMAGE:IMAGE_56}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(160, 11, 'Mocha', 'mocha-socola-nong-da', 'Sự kết hợp ngọt ngào giữa espresso, socola đen và sữa nóng sánh mịn.', 48000, '/images/products/mocha.png', '{{DATA:IMAGE:IMAGE_54}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(161, 11, 'Caramel macchiato', 'caramel-macchiato-coffee', 'Sữa tươi đánh bọt, cà phê espresso và những vệt sốt caramel óng ả ngọt ngào.', 48000, '/images/products/caramel-macchiato.png', '{{DATA:IMAGE:IMAGE_53}}', 1, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(162, 11, 'Espresso', 'espresso-shot', 'Một shot cà phê đậm đặc chiết xuất áp suất cao với lớp crema vàng dày mịn.', 30000, '/images/products/espresso.png', '{{DATA:IMAGE:IMAGE_55}}', 0, 0, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(163, 11, 'Cà phê cốt dừa', 'ca-phe-cot-dua-da-xay', 'Cà phê đậm đà hòa cùng nước cốt dừa xay đá tuyết béo bùi thơm lừng.', 45000, '/images/products/ca-phe-cot-dua.png', '{{DATA:IMAGE:IMAGE_52}}', 1, 1, 1, 1, 'DRINK', 0, 0, 0, 'Tương ớt cay nồng', '1 phần'),
(164, 13, 'Cá Viên Chiên Thập Cẩm Mẹt Lớn', 'ca-vien-chien-thap-cam-met-lon', 'Mẹt viên chiên ngập tràn cá viên, bò viên, tôm viên, hồ lô, xúc xích và chả giò mini chiên ráo dầu vàng óng, ăn kèm dưa leo giòn và tương đen xào đặc biệt.', 65000, '/images/products/ca-vien-chien-thap-cam-met-lon.png', '{{DATA:IMAGE:IMAGE_51}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương đen & Tương ớt xào tỏi', '1 mẹt (khoảng 25 viên đủ 2-3 người ăn)'),
(165, 13, 'Cá Viên Chiên Truyền Thống', 'ca-vien-chien-truyen-thong', 'Cá viên chiên giòn thơm, dai ngọt tự nhiên, phồng tròn chấm tương ớt hoặc tương đen đậm vị.', 25000, '/images/products/ca-vien-chien-truyen-thong.png', '{{DATA:IMAGE:IMAGE_50}}', 0, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt & tương đen', '1 phần (10 viên)'),
(166, 13, 'Bò Viên Chiên Gân Giòn', 'bo-vien-chien-gan-gion', 'Bò viên gân giòn sần sật, thơm ngậy mùi tiêu đen và bò tươi chiên nóng sốt.', 32000, '/images/products/bo-vien-chien-gan-gion.png', '{{DATA:IMAGE:IMAGE_48}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương đen sa tế', '1 phần (8 viên)'),
(167, 13, 'Tôm Viên Chiên Giòn Rụm', 'tom-vien-chien-gion-rum', 'Thịt tôm tươi xay nhuyễn tạo nên viên tôm thơm ngậy vị ngọt hải sản.', 30000, '/images/products/tom-vien-chien-gion-rum.png', '{{DATA:IMAGE:IMAGE_49}}', 0, 0, 1, 1, 'FOOD', 0, 0, 1, 'Sốt bơ trứng & tương ớt', '1 phần (8 viên)'),
(168, 13, 'Mực Viên Chiên Nóng', 'muc-vien-chien-nong', 'Mực viên dai ngọt đậm đà vị biển, chiên vàng giòn ráo dầu.', 32000, '/images/products/muc-vien-chien-nong.png', '{{DATA:IMAGE:IMAGE_47}}', 0, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt cay nồng', '1 phần (8 viên)'),
(169, 13, 'Hồ Lô Nướng / Chiên Giòn', 'ho-lo-nuong-chien-gion', 'Hồ lô thịt tươi ngọt thơm mỡ màng, chiên giòn vỏ bên ngoài mọng nước bên trong.', 35000, '/images/products/ho-lo-nuong-chien-gion.png', '{{DATA:IMAGE:IMAGE_46}}', 1, 1, 1, 1, 'FOOD', 0, 0, 1, 'Tương đen & tương ớt xào sa tế', '1 phần (8 viên hồ lô)'),
(170, 13, 'Phô Mai Viên Chiên Giòn Tan', 'pho-mai-vien-chien-gion-tan', 'Lớp vỏ ngoài giòn rụm bao bọc nhân phô mai béo ngậy chảy tràn khi cắn.', 38000, '/images/products/pho-mai-vien-chien-gion-tan.png', '{{DATA:IMAGE:IMAGE_45}}', 1, 1, 1, 1, 'FOOD', 0, 0, 1, 'Sốt bơ tỏi & tương ớt ngọt', '1 phần (6 viên)'),
(171, 14, 'Chân Gà Rút Xương Sốt Thái Cay Giòn', 'chan-ga-rut-xuong-sot-thai-cay-gion', 'Chân gà tươi rút xương giòn sần sật thấm đẫm sốt Thái cay nồng đậm vị, xoài xanh non, cóc bao tử và sả tắc ngập tràn hương thơm quyến rũ.', 69000, '/images/products/chan-ga-rut-xuong-sot-thai.png', '{{DATA:IMAGE:IMAGE_44}}', 1, 0, 1, 1, 'FOOD', 3, 1, 1, 'Nước sốt Thái đặc chế chua cay', '1 phần (khoảng 350g kèm xoài cóc bao tử)'),
(172, 14, 'Chân Gà Ngâm Sả Tắc Truyền Thống', 'chan-ga-ngam-sa-tac-truyen-thong', 'Chân gà ngâm sả tắc giòn dai sần sật, hương thơm sả cây, lá chanh và vị chua thanh mát của tắc quả.', 65000, '/images/products/chan-ga-ngam-sa-tac.png', '{{DATA:IMAGE:IMAGE_42}}', 0, 0, 1, 1, 'FOOD', 1, 1, 1, 'Muối tiêu chanh ớt xanh', '1 phần (khoảng 350g)'),
(173, 14, 'Cánh Gà Chiên Nước Mắm Tỏi Ớt', 'canh-ga-chien-nuoc-mam-toi-ot', 'Cánh gà chiên giòn tan phủ đều lớp nước mắm tỏi ớt kẹo ngọt thơm nức mũi, đậm đà khó cưỡng.', 58000, '/images/products/canh-ga-chien-nuoc-mam.png', '{{DATA:IMAGE:IMAGE_43}}', 1, 0, 1, 1, 'FOOD', 1, 1, 0, 'Sốt mắm tỏi kẹo', '1 phần (3 cánh lớn)'),
(174, 14, 'Gà Lắc Phô Mai Béo Ngậy', 'ga-lac-pho-mai-beo-ngay', 'Thịt gà ức phi lê cắt miếng chiên vàng rụm lắc ngập bột phô mai béo ngọt thơm phức.', 45000, '/images/products/ga-lac-pho-mai.png', '{{DATA:IMAGE:IMAGE_41}}', 1, 1, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt chua ngọt & Sốt mayonnaise', '1 phần (200g thịt gà viên)'),
(175, 14, 'Gà Popcorn Chiên Giòn', 'ga-popcorn-chien-gion', 'Gà viên popcorn giòn rụm cắn vui tai, bên trong mọng nước mềm thơm.', 42000, '/images/products/ga-popcorn-chien-gion.png', '{{DATA:IMAGE:IMAGE_40}}', 0, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương cà & tương ớt', '1 phần (khoảng 180g)'),
(176, 15, 'Khoai Tây Lắc Phô Mai Đặc Biệt', 'khoai-tay-lac-pho-mai-dac-biet', 'Khoai tây sợi vàng ươm nhập khẩu chiên giòn tan, phủ lớp bột phô mai Hàn Quốc thơm lừng ngậy béo khó quên.', 35000, '/images/products/khoai-tay-lac-pho-mai.png', '{{DATA:IMAGE:IMAGE_39}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt & Mayonnaise', '1 phần tiêu chuẩn (250g)'),
(177, 15, 'Khoai Tây Lắc Rong Biển Thơm Giòn', 'khoai-tay-lac-rong-bien-thom-gion', 'Sự kết hợp giữa vị mằn mặn của rong biển nướng và độ giòn rụm của khoai tây sợi tươi.', 35000, '/images/products/khoai-tay-lac-rong-bien.png', '{{DATA:IMAGE:IMAGE_36}}', 0, 1, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt cay', '1 phần (250g)'),
(178, 15, 'Khoai Lang Kén Nước Cốt Dừa', 'khoai-lang-ken-nuoc-cot-dua', 'Khoai lang kén bùi ngọt, dẻo thơm thoang thoảng mùi nước cốt dừa và mè đen béo ngậy.', 32000, '/images/products/khoai-lang-ken.png', '{{DATA:IMAGE:IMAGE_38}}', 1, 0, 1, 1, 'FOOD', 0, 0, 0, 'Tương ớt', '1 phần (12 kén)'),
(179, 15, 'Khoai Tây Chiên Sốt Phô Mai Tan Chảy', 'khoai-tay-chien-sot-pho-mai-tan-chay', 'Đĩa khoai tây chiên nóng hổi rưới ngập sốt cheddar cheese tan chảy béo mặn thơm ngất ngây.', 42000, '/images/products/khoai-tay-sot-pho-mai.png', '{{DATA:IMAGE:IMAGE_37}}', 1, 1, 1, 1, 'FOOD', 0, 0, 1, 'Sốt phô mai cheddar tan chảy', '1 phần lớn'),
(180, 16, 'Phô Mai Que Kéo Sợi Khổng Lồ', 'pho-mai-que-keo-soi-khong-lo', 'Phô mai que Mozzarella hảo hạng chiên xù vàng ruộm, kéo sợi dài miên man béo thơm nức mũi.', 36000, '/images/products/pho-mai-que-keo-soi.png', '{{DATA:IMAGE:IMAGE_35}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương cà & Mayonnaise chua ngọt', '1 phần (4 que lớn)'),
(181, 16, 'Xúc Xích Lốc Xoáy Chiên Giòn', 'xuc-xich-loc-xoay-chien-gion', 'Xúc xích Đức xông khói cắt lốc xoáy tẩm bột chiên giòn rụm bên ngoài mọng nước bên trong.', 28000, '/images/products/xuc-xich-loc-xoay.png', '{{DATA:IMAGE:IMAGE_33}}', 0, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt & tương cà', '1 cây lớn'),
(182, 16, 'Nem Chua Rán Hà Nội Chuẩn Vị', 'nem-chua-ran-ha-noi-chuan-vi', 'Nem chua rán Hà Nội lăn bột chiên xù giòn rụm bên ngoài dẻo dính bên trong, ăn kèm dưa chuột tươi và tương ớt cay ngọt.', 45000, '/images/products/nem-chua-ran-ha-noi.png', '{{DATA:IMAGE:IMAGE_34}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt Hà Nội chua cay', '1 phần (6 chiếc)'),
(183, 16, 'Há Cảo Tôm Thịt Chiên Giòn', 'ha-cao-tom-thit-chien-gion', 'Há cảo nhân tôm thịt đậm vị gói vỏ mỏng chiên vàng giòn rụm, chấm giấm đen hoặc tương ớt sa tế.', 38000, '/images/products/ha-cao-tom-thit-chien.png', '{{DATA:IMAGE:IMAGE_31}}', 0, 1, 1, 1, 'FOOD', 0, 0, 1, 'Nước tương giấm đỏ xào sa tế', '1 phần (8 chiếc)'),
(184, 17, 'Bánh Tráng Trộn Milkyverse Đặc Biệt', 'banh-trang-tron-milkyverse-dac-biet', 'Bánh tráng phơi sương dẻo mềm, ngập tràn topping: bò khô miếng, khô gà lá chanh, tép sấy, trứng cút lòng đào, xoài chua thái sợi, rau răm và nước sốt bò sa tế thơm cay bí truyền.', 35000, '/images/products/banh-trang-tron-milkyverse.png', '{{DATA:IMAGE:IMAGE_32}}', 1, 0, 1, 1, 'FOOD', 2, 1, 1, 'Nước sốt bò sa tế đặc biệt', '1 phần lớn ngập topping'),
(185, 17, 'Bánh Tráng Nướng Đà Lạt Trứng Thịt Xúc Xích', 'banh-trang-nuong-da-lat-trung-thit-xuc-xich', '''Pizza Việt Nam'' nướng than hồng giòn rụm, phết trứng gà béo ngậy, hành hoa, ruốc thịt, xúc xích và sốt mayonnaise bơ trứng.', 30000, '/images/products/banh-trang-nuong-da-lat.png', '{{DATA:IMAGE:IMAGE_29}}', 1, 0, 1, 1, 'FOOD', 1, 1, 1, 'Mayonnaise & tương ớt nướng', '1 chiếc bánh lớn'),
(186, 17, 'Bánh Tráng Cuốn Bơ Sốt Me Tắc', 'banh-trang-cuon-bo-sot-me-tac', 'Từng cuộn bánh tráng dẻo thơm cuốn trứng cút, khô bò, tép sấy, hành phi giòn tan ngập trong sốt bơ béo ngậy và sốt me chua cay.', 35000, '/images/products/banh-trang-cuon-bo-me.png', '{{DATA:IMAGE:IMAGE_30}}', 1, 1, 1, 1, 'FOOD', 2, 1, 1, 'Sốt bơ trứng & sốt me cay', '1 phần (8 cuốn cắt khúc)'),
(187, 18, 'Trứng Chén Nướng Phô Mai Xúc Xích Pate', 'trung-chen-nuong-pho-mai-xuc-xich-pate', 'Chén sứ nướng than hoa nóng bỏng, 4 quả trứng cút tươi phủ đầy phô mai Mozzarella kéo sợi, xúc xích xông khói, pate thơm lừng và mỡ hành béo ngậy.', 32000, '/images/products/trung-chen-nuong.png', '{{DATA:IMAGE:IMAGE_28}}', 1, 0, 1, 1, 'FOOD', 1, 1, 1, 'Nước sốt chua ngọt & muối tiêu tắc', '1 chén nướng nóng hổi'),
(188, 18, 'Trứng Cút Lộn Xào Me Chua Ngọt', 'trung-cut-lon-xao-me-chua-ngot', 'Trứng cút lộn bùi béo đảo trong nước sốt me kẹo chua ngọt sánh mịn, rắc thêm đậu phộng rang thơm nức và rau răm.', 38000, '/images/products/trung-cut-lon-xao-me.png', '{{DATA:IMAGE:IMAGE_24}}', 1, 1, 1, 1, 'FOOD', 2, 1, 0, 'Sốt me chua ngọt sánh đặc', '1 đĩa (15 quả)'),
(189, 19, 'Mì Cay Hàn Quốc 7 Cấp Độ Hải Sản Thập Cẩm', 'mi-cay-han-quoc-7-cap-do-hai-san-thap-cam', 'Thố đá sôi sục nghi ngút khói với mì sợi Hàn Quốc dai giòn, tôm sú tươi, mực khoanh giòn ngọt, bò Mỹ cuộn, nấm kim châm và bắp cải tím trong nước súp kim chi cay tê tái chuẩn 7 cấp độ.', 69000, '/images/products/mi-cay-hai-san.png', '{{DATA:IMAGE:IMAGE_27}}', 1, 0, 1, 1, 'FOOD', 3, 1, 0, 'Tương ớt cay nồng', '1 thố đá lớn đầy đủ tôm, mực, bò Mỹ, xúc xích'),
(190, 19, 'Mì Cay Bò Mỹ Cuộn Nấm Kim Châm', 'mi-cay-bo-my-cuon-nam-kim-cham', 'Nước dùng cay chua ngọt kim chi cay xé lưỡi hòa quyện cùng từng dải thịt bò Mỹ mềm tan và nấm kim châm giòn sần sật.', 65000, '/images/products/mi-cay-bo-my.png', '{{DATA:IMAGE:IMAGE_25}}', 1, 1, 1, 1, 'FOOD', 3, 1, 0, 'Tương ớt cay nồng', '1 thố đá bò Mỹ hảo hạng'),
(191, 19, 'Mì Trộn Xúc Xích Phô Mai Trứng Lòng Đào', 'mi-tron-xuc-xich-pho-mai-trung-long-dao', 'Mì trộn Indomie sốt cay đậm đà, phủ trứng lòng đào béo ngậy, xúc xích rán và phô mai mozzarella kéo sợi thơm phức.', 48000, '/images/products/mi-tron-xuc-xich-pho-mai.png', '{{DATA:IMAGE:IMAGE_26}}', 1, 0, 1, 1, 'FOOD', 2, 1, 0, 'Tương ớt cay nồng', '1 tô mì trộn lớn'),
(192, 20, 'Cơm Chiên Bò Kim Chi Trứng Ốp La', 'com-chien-bo-kim-chi-trung-op-la', 'Cơm chiên hạt tơi vàng óng đảo cùng thịt bò Mỹ thái mỏng và kim chi cải thảo chua cay giòn tan, kèm trứng ốp la lòng đào và canh rong biển thanh mát.', 59000, '/images/products/com-chien-bo-kim-chi.png', '{{DATA:IMAGE:IMAGE_22}}', 1, 0, 1, 1, 'FOOD', 1, 1, 0, 'Tương ớt cay nồng', '1 đĩa cơm đầy đặn kèm súp rong biển'),
(193, 20, 'Cơm Chiên Hải Sản Hoàng Kim', 'com-chien-hai-san-hoang-kim', 'Hạt cơm được bao bọc lớp lòng đỏ trứng muối béo ngậy, chiên giòn cùng tôm tươi, mực giòn và đậu Hà Lan ngọt bùi.', 62000, '/images/products/com-chien-hai-san-hoang-kim.png', '{{DATA:IMAGE:IMAGE_23}}', 0, 1, 1, 1, 'FOOD', 0, 0, 0, 'Tương ớt cay nồng', '1 đĩa lớn'),
(194, 20, 'Kimbap Chiên Xù Giòn Rụm', 'kimbap-chien-xu-gion-rum', 'Cơm cuộn rong biển Hàn Quốc nhân thanh cua, trứng, xúc xích và dưa chuột lăn bột xù chiên vàng rụm chấm mayonnaise tương cà.', 39000, '/images/products/kimbap-chien-xu.png', '{{DATA:IMAGE:IMAGE_21}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Mayonnaise & tương ớt tương cà', '1 cuộn lớn (10 khoanh)'),
(195, 21, 'Lòng Non Nướng Sa Tế Cay Giòn Than Hoa', 'long-non-nuong-sa-te-cay-gion-than-hoa', 'Lòng non tươi làm sạch kỹ càng, tẩm ướp sa tế cay cay đượm vị mật ong, nướng trên than hoa xì xèo vàng ươm giòn sần sật.', 68000, '/images/products/long-non-nuong-sa-te.png', '{{DATA:IMAGE:IMAGE_19}}', 1, 0, 1, 1, 'FOOD', 3, 1, 1, 'Muối ớt xanh chua cay & mắm nêm', '1 đĩa nướng nóng (300g kèm dưa leo, rau răm)'),
(196, 21, 'Dồi Sụn Nướng Than Hoa Giòn Rụm', 'doi-sun-nuong-than-hoa-gion-rum', 'Dồi sụn thịt heo thơm nức mùi húng quế và hành hoa, sụn giòn sần sật bên trong nướng vàng ươm lớp vỏ ngoài.', 55000, '/images/products/doi-sun-nuong.png', '{{DATA:IMAGE:IMAGE_20}}', 1, 1, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt cay & sốt me', '1 phần (6 khoanh dài)'),
(197, 21, 'Sụn Gà Chiên Nước Mắm / Rang Muối Hồng Kông', 'sun-ga-chien-nuoc-mam-rang-muoi-hong-kong', 'Sụn ức gà giòn sần sật rang muối Hồng Kông thơm ngát mùi sả gừng lá chanh giòn rụm khó quên.', 59000, '/images/products/sun-ga-chien-nuoc-mam.png', '{{DATA:IMAGE:IMAGE_17}}', 0, 1, 1, 1, 'FOOD', 0, 0, 1, 'Muối tiêu chanh ớt', '1 đĩa (khoảng 250g)'),
(198, 22, 'Bắp Xào Bơ Tép Mỡ Hành Phô Mai', 'bap-xao-bo-tep-mo-hanh-pho-mai', 'Bắp mỹ ngọt giòn xào cùng bơ Tường An thơm lừng, tép sấy đậm vị, hành hoa tươi và rắc phô mai kéo sợi dẻo dai béo ngậy.', 32000, '/images/products/bap-xao-bo-pho-mai.png', '{{DATA:IMAGE:IMAGE_18}}', 1, 0, 1, 1, 'FOOD', 0, 0, 1, 'Tương ớt chua cay', '1 phần lớn nóng hổi'),
(199, 22, 'Bánh Gạo Tokbokki Cay Ngọt Sốt Phô Mai', 'banh-gao-tokbokki-cay-ngot-sot-pho-mai', 'Bánh gạo dẻo mềm Hàn Quốc đun trong sốt Gochujang cay ngọt đậm đà, ngập tràn chả cá, xúc xích và phô mai béo ngậy chảy tràn.', 45000, '/images/products/tokbokki-pho-mai.png', '{{DATA:IMAGE:IMAGE_16}}', 1, 1, 1, 1, 'FOOD', 2, 1, 0, 'Tương ớt cay nồng', '1 phần thố tokbokki đầy ắp'),
(200, 22, 'Khô Gà Lá Chanh Cay Xé Thơm Lừng', 'kho-ga-la-chanh-cay-xe-thom-lung', 'Từng sợi thịt gà xé dai ngọt đượm vị mắm tỏi ớt cay nồng, thơm phức hương lá chanh tươi sấy giòn.', 38000, '/images/products/kho-ga-la-chanh.png', '{{DATA:IMAGE:IMAGE_15}}', 0, 0, 1, 1, 'FOOD', 0, 0, 0, 'Tương ớt cay nồng', 'Hũ 150g'),
(201, 23, 'Combo trà sữa và cá viên chiên', 'combo-tra-sua-va-ca-vien-chien', '1 Ly Trà Sữa Truyền Thống trân châu đen size M + 1 Phần Cá Viên Chiên sốt tương đen sa tế nóng hổi giòn rụm.', 72000, '/images/products/combo-tra-sua-ca-vien-chien.png', '{{DATA:IMAGE:IMAGE_13}}', 1, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo trà sữa và cá viên chiên tiết kiệm'),
(202, 23, 'Combo trà sữa và khoai tây chiên', 'combo-tra-sua-va-khoai-tay-chien', '1 Ly Trà Sữa Thái Xanh size M + 1 Phần Khoai Tây Chiên lắc phô mai giòn rụm thơm lừng.', 68000, '/images/products/combo-tra-sua-khoai-tay-chien.png', '{{DATA:IMAGE:IMAGE_14}}', 1, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo trà sữa và khoai tây chiên tiết kiệm'),
(203, 23, 'Combo trà sữa và bánh tráng trộn', 'combo-tra-sua-va-banh-trang-tron', '1 Ly Trà Sữa Ô Long Nướng size M + 1 Phần Bánh Tráng Trộn bò khô tép sấy sốt sa tế đặc biệt.', 69000, '/images/products/combo-tra-sua-banh-trang-tron.png', '{{DATA:IMAGE:IMAGE_9}}', 1, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo trà sữa và bánh tráng trộn tiết kiệm'),
(204, 23, 'Combo trà trái cây và chân gà sả tắc', 'combo-tra-trai-cay-va-chan-ga-sa-tac', '1 Ly Trà Đào Cam Sả size L giải nhiệt + 1 Phần Chân Gà Sả Tắc giòn sần sật chua cay tê lưỡi.', 89000, '/images/products/combo-tra-trai-cay-chan-ga-sa-tac.png', '{{DATA:IMAGE:IMAGE_10}}', 1, 1, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo trà trái cây và chân gà sả tắc tiết kiệm'),
(205, 23, 'Combo trà sữa và phô mai que', 'combo-tra-sua-va-pho-mai-que', '1 Ly Trà Sữa Socola size M + 3 Cây Phô Mai Que kéo sợi ngập tràn chấm tương cà sốt bơ.', 72000, '/images/products/combo-tra-sua-pho-mai-que.png', '{{DATA:IMAGE:IMAGE_12}}', 0, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo trà sữa và phô mai que tiết kiệm'),
(206, 23, 'Combo trà sữa và xúc xích chiên', 'combo-tra-sua-va-xuc-xich-chien', '1 Ly Trà Sữa Trân Châu Hoàng Kim size M + 2 Cây Xúc Xích Đức chiên khía lốc xoáy nóng sốt.', 65000, '/images/products/combo-tra-sua-xuc-xich-chien.png', '{{DATA:IMAGE:IMAGE_11}}', 0, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo trà sữa và xúc xích chiên tiết kiệm'),
(207, 23, 'Combo nước ép và đồ ăn vặt', 'combo-nuoc-ep-va-do-an-vat', '1 Ly Nước Ép Ổi Hồng nguyên chất giàu vitamin C + 1 Phần Nem Chua Rán phố cổ giòn rụm.', 75000, '/images/products/combo-nuoc-ep-do-an-vat.png', '{{DATA:IMAGE:IMAGE_8}}', 0, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo nước ép và đồ ăn vặt tiết kiệm'),
(208, 23, 'Combo đồ uống và mì cay', 'combo-do-uong-va-mi-cay', '1 Thố Mì Cay Hàn Quốc hải sản bò Mỹ cấp độ cay tùy chọn + 1 Ly Hồng Trà Macchiato mát lạnh chữa cay.', 99000, '/images/products/combo-do-uong-mi-cay.png', '{{DATA:IMAGE:IMAGE_3}}', 1, 1, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo đồ uống và mì cay tiết kiệm'),
(209, 23, 'Combo đồ uống và cơm chiên', 'combo-do-uong-va-com-chien', '1 Đĩa Cơm Chiên Kim Chi Trứng Lòng Đào thơm nức + 1 Ly Trà Tắc khổng lồ mát ruột chống ngấy.', 95000, '/images/products/combo-do-uong-com-chien.png', '{{DATA:IMAGE:IMAGE_7}}', 0, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo đồ uống và cơm chiên tiết kiệm'),
(210, 23, 'Combo một người', 'combo-mot-nguoi-solo-treat', 'Khẩu phần solo chuẩn vị: 1 Ly Trà Sữa MilkyVerse Signature size M + 1 Phần Hồ Lô Chiên giòn thơm.', 65000, '/images/products/combo-mot-nguoi.png', '{{DATA:IMAGE:IMAGE_6}}', 1, 0, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo một người tiết kiệm'),
(211, 23, 'Combo hai người', 'combo-hai-nguoi-doi-ban-than', 'Bữa tiệc đôi bạn: 2 Ly Trà Sữa Tự Chọn size M + 1 Mẹt Viên Chiên Thập Cẩm + 1 Phần Khoai Tây Lắc Phô Mai.', 135000, '/images/products/combo-hai-nguoi.png', '{{DATA:IMAGE:IMAGE_5}}', 1, 1, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo hai người tiết kiệm'),
(212, 23, 'Combo nhóm bạn', 'combo-nhom-ban-party-sieu-vui', 'Party thịnh soạn 4 người: 4 Ly Đồ Uống Size L + 1 Mẹt Viên Chiên Lớn + 1 Hộp Chân Gà Sốt Thái + 2 Bánh Tráng Trộn.', 260000, '/images/products/combo-nhom-ban.png', '{{DATA:IMAGE:IMAGE_4}}', 1, 1, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo nhóm bạn tiết kiệm'),
(213, 23, 'Combo tự chọn đồ uống và đồ ăn', 'combo-tu-chon-do-uong-va-do-an', 'Tự do ghép đôi 1 món đồ uống bất kỳ (size M) và 1 món ăn vặt yêu thích với ưu đãi tiết kiệm 15%.', 85000, '/images/products/combo-tu-chon.png', '{{DATA:IMAGE:IMAGE_2}}', 0, 1, 1, 1, 'COMBO', 0, 0, 0, 'Tương ớt cay nồng', 'Combo tự chọn đồ uống và đồ ăn tiết kiệm');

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
