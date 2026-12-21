using Microsoft.EntityFrameworkCore;
using MilkyVerse.Api.Models;

namespace MilkyVerse.Api.Data;

public static class DbInitializer
{
    private static async Task EnsureColumnExistsAsync(MilkyVerseDbContext context, string tableName, string columnName, string columnType)
    {
        try
        {
            var connection = context.Database.GetDbConnection();
            if (connection.State != System.Data.ConnectionState.Open)
            {
                await connection.OpenAsync();
            }

            bool columnExists = false;
            if (context.Database.IsSqlite())
            {
                using var cmd = connection.CreateCommand();
                cmd.CommandText = $"PRAGMA table_info({tableName});";
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    if (string.Equals(reader["name"]?.ToString(), columnName, StringComparison.OrdinalIgnoreCase))
                    {
                        columnExists = true;
                        break;
                    }
                }
            }
            else
            {
                using var cmd = connection.CreateCommand();
                cmd.CommandText = $"SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{tableName}' AND COLUMN_NAME = '{columnName}';";
                var result = await cmd.ExecuteScalarAsync();
                columnExists = Convert.ToInt32(result) > 0;
            }

            if (!columnExists)
            {
                await context.Database.ExecuteSqlRawAsync($"ALTER TABLE {tableName} ADD COLUMN {columnName} {columnType};");
            }
        }
        catch
        {
            // Best effort migration fallback
        }
    }

    private static async Task PurgeFoodDataAsync(MilkyVerseDbContext context)
    {
        try
        {
            // 1. Remove ComboItems & Food/Combo Products
            var nonDrinkProducts = await context.Products
                .Where(p => p.ProductType != "DRINK")
                .ToListAsync();

            if (nonDrinkProducts.Count > 0)
            {
                var nonDrinkIds = nonDrinkProducts.Select(p => p.Id).ToList();

                var comboItems = await context.ComboItems
                    .Where(ci => nonDrinkIds.Contains(ci.ComboProductId) || nonDrinkIds.Contains(ci.IncludedProductId))
                    .ToListAsync();
                if (comboItems.Count > 0) context.ComboItems.RemoveRange(comboItems);

                var foodReviews = await context.ProductReviews
                    .Where(r => nonDrinkIds.Contains(r.ProductId))
                    .ToListAsync();
                if (foodReviews.Count > 0) context.ProductReviews.RemoveRange(foodReviews);

                var foodRecipes = await context.Recipes
                    .Where(r => nonDrinkIds.Contains(r.ProductId))
                    .ToListAsync();
                if (foodRecipes.Count > 0) context.Recipes.RemoveRange(foodRecipes);

                // Detach ProductId from historical OrderDetails so FK doesn't block deletion
                var linkedOrderDetails = await context.OrderDetails
                    .Where(od => od.ProductId.HasValue && nonDrinkIds.Contains(od.ProductId.Value))
                    .ToListAsync();
                foreach (var od in linkedOrderDetails) od.ProductId = null;

                var linkedAiCart = await context.AICartItems
                    .Where(a => a.ProductId.HasValue && nonDrinkIds.Contains(a.ProductId.Value))
                    .ToListAsync();
                if (linkedAiCart.Count > 0) context.AICartItems.RemoveRange(linkedAiCart);

                await context.SaveChangesAsync();
                context.Products.RemoveRange(nonDrinkProducts);
                await context.SaveChangesAsync();
            }

            // 2. Remove Food/Combo Categories
            var nonDrinkCategories = await context.Categories
                .Where(c => c.CategoryType != "DRINK")
                .ToListAsync();
            if (nonDrinkCategories.Count > 0)
            {
                context.Categories.RemoveRange(nonDrinkCategories);
                await context.SaveChangesAsync();
            }

            // 3. Remove Food Ingredients & related batches/toppings/receipts/audits
            var foodIngredients = await context.Ingredients
                .Where(i => i.CategoryType == "FOOD")
                .ToListAsync();
            if (foodIngredients.Count > 0)
            {
                var foodIngIds = foodIngredients.Select(i => i.Id).ToList();

                var foodToppings = await context.Toppings
                    .Where(t => t.IngredientId.HasValue && foodIngIds.Contains(t.IngredientId.Value))
                    .ToListAsync();
                if (foodToppings.Count > 0) context.Toppings.RemoveRange(foodToppings);

                var foodBatches = await context.StockBatches
                    .Where(b => foodIngIds.Contains(b.IngredientId))
                    .ToListAsync();
                if (foodBatches.Count > 0) context.StockBatches.RemoveRange(foodBatches);

                var foodReceiptItems = await context.PurchaseReceiptItems
                    .Where(pri => foodIngIds.Contains(pri.IngredientId))
                    .ToListAsync();
                if (foodReceiptItems.Count > 0) context.PurchaseReceiptItems.RemoveRange(foodReceiptItems);

                var foodAuditItems = await context.StockAuditItems
                    .Where(sai => foodIngIds.Contains(sai.IngredientId))
                    .ToListAsync();
                if (foodAuditItems.Count > 0) context.StockAuditItems.RemoveRange(foodAuditItems);

                var foodTx = await context.InventoryTransactions
                    .Where(t => foodIngIds.Contains(t.IngredientId))
                    .ToListAsync();
                if (foodTx.Count > 0) context.InventoryTransactions.RemoveRange(foodTx);

                var foodRecipeIngs = await context.RecipeIngredients
                    .Where(ri => foodIngIds.Contains(ri.IngredientId))
                    .ToListAsync();
                if (foodRecipeIngs.Count > 0) context.RecipeIngredients.RemoveRange(foodRecipeIngs);

                await context.SaveChangesAsync();
                context.Ingredients.RemoveRange(foodIngredients);
                await context.SaveChangesAsync();
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[MilkyVerse Warning] PurgeFoodDataAsync: {ex.Message}");
        }
    }

    public static async Task SeedAsync(MilkyVerseDbContext context)
    {
        await context.Database.EnsureCreatedAsync();
        if (context.Database.IsSqlite())
        {
            try
            {
                await context.Database.ExecuteSqlRawAsync("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;");
            }
            catch
            {
                // Ignore if currently busy
            }
        }
        await EnsureColumnExistsAsync(context, "Users", "AvatarUrl", "TEXT");
        await EnsureColumnExistsAsync(context, "Products", "ImagePlaceholder", "TEXT");
        await EnsureColumnExistsAsync(context, "Orders", "CancelReason", "TEXT");
        await EnsureColumnExistsAsync(context, "Orders", "PaymentExpiresAt", "TEXT");
        await EnsureColumnExistsAsync(context, "Orders", "PaidAt", "TEXT");
        await EnsureColumnExistsAsync(context, "Orders", "PayOsOrderCode", "INTEGER");
        await EnsureColumnExistsAsync(context, "Orders", "PaymentConfirmedByUserId", "INTEGER");
        await EnsureColumnExistsAsync(context, "Orders", "PaymentConfirmedByName", "TEXT");
        await EnsureColumnExistsAsync(context, "DeliveryAssignments", "CodCollectedAt", "TEXT");
        await EnsureColumnExistsAsync(context, "DeliveryAssignments", "CollectedByUserId", "INTEGER");
        await EnsureColumnExistsAsync(context, "OrderStatusHistories", "ChangedByUserId", "INTEGER");
        await EnsureColumnExistsAsync(context, "OrderStatusHistories", "ChangedByName", "TEXT");
        await EnsureColumnExistsAsync(context, "OrderStatusHistories", "ChangedByRole", "TEXT");
        await EnsureColumnExistsAsync(context, "PaymentTransactions", "PayOsOrderCode", "INTEGER");
        await EnsureColumnExistsAsync(context, "PaymentTransactions", "PayOsPaymentLinkId", "TEXT");
        await EnsureColumnExistsAsync(context, "ChatSessions", "UpdatedAt", "TEXT");
        await EnsureColumnExistsAsync(context, "ChatMessages", "ToolCallsJson", "TEXT");
        await EnsureColumnExistsAsync(context, "ChatMessages", "AgentPayloadJson", "TEXT");

        try
        {
            if (context.Database.IsSqlite())
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS FavoriteRecipes (
                        Id INTEGER PRIMARY KEY AUTOINCREMENT,
                        UserId INTEGER NULL,
                        SessionId INTEGER NULL,
                        RecipeName TEXT NOT NULL,
                        TeaBaseId TEXT NOT NULL DEFAULT 'black_tea',
                        TeaBaseName TEXT NOT NULL DEFAULT '',
                        MilkId TEXT NOT NULL DEFAULT 'fresh_milk',
                        MilkName TEXT NOT NULL DEFAULT '',
                        Size TEXT NOT NULL DEFAULT 'M',
                        SugarLevel TEXT NOT NULL DEFAULT '50%',
                        IceLevel TEXT NOT NULL DEFAULT '70%',
                        ToppingIdsJson TEXT NOT NULL DEFAULT '[]',
                        ToppingNamesJson TEXT NOT NULL DEFAULT '[]',
                        UnitPrice NUMERIC NOT NULL DEFAULT 0,
                        Notes TEXT NOT NULL DEFAULT '',
                        IsReferenceFormula INTEGER NOT NULL DEFAULT 0,
                        CreatedAt TEXT NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS AICartItems (
                        Id INTEGER PRIMARY KEY AUTOINCREMENT,
                        UserId INTEGER NULL,
                        SessionId INTEGER NULL,
                        ProductId INTEGER NULL,
                        ProductName TEXT NOT NULL,
                        ItemType TEXT NOT NULL DEFAULT 'DRINK',
                        ImageUrl TEXT NOT NULL DEFAULT '',
                        Size TEXT NOT NULL DEFAULT 'M',
                        SugarLevel TEXT NOT NULL DEFAULT '50%',
                        IceLevel TEXT NOT NULL DEFAULT '70%',
                        SpicyLevel TEXT NOT NULL DEFAULT 'Không cay',
                        DippingSauce TEXT NOT NULL DEFAULT 'Tương ớt',
                        PortionSize TEXT NOT NULL DEFAULT 'Tiêu chuẩn',
                        UnitPrice NUMERIC NOT NULL DEFAULT 0,
                        Quantity INTEGER NOT NULL DEFAULT 1,
                        TotalPrice NUMERIC NOT NULL DEFAULT 0,
                        IsCustomDIY INTEGER NOT NULL DEFAULT 0,
                        CustomNotes TEXT NOT NULL DEFAULT '',
                        ToppingsJson TEXT NOT NULL DEFAULT '[]',
                        CreatedAt TEXT NOT NULL
                    );
                ");
            }
            else
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS FavoriteRecipes (
                        Id INT AUTO_INCREMENT PRIMARY KEY,
                        UserId INT NULL,
                        SessionId INT NULL,
                        RecipeName VARCHAR(150) NOT NULL,
                        TeaBaseId VARCHAR(50) NOT NULL DEFAULT 'black_tea',
                        TeaBaseName VARCHAR(100) NOT NULL DEFAULT '',
                        MilkId VARCHAR(50) NOT NULL DEFAULT 'fresh_milk',
                        MilkName VARCHAR(100) NOT NULL DEFAULT '',
                        Size VARCHAR(20) NOT NULL DEFAULT 'M',
                        SugarLevel VARCHAR(20) NOT NULL DEFAULT '50%',
                        IceLevel VARCHAR(20) NOT NULL DEFAULT '70%',
                        ToppingIdsJson TEXT NOT NULL,
                        ToppingNamesJson TEXT NOT NULL,
                        UnitPrice DECIMAL(12,2) NOT NULL DEFAULT 0,
                        Notes VARCHAR(500) NOT NULL DEFAULT '',
                        IsReferenceFormula TINYINT(1) NOT NULL DEFAULT 0,
                        CreatedAt DATETIME NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS AICartItems (
                        Id INT AUTO_INCREMENT PRIMARY KEY,
                        UserId INT NULL,
                        SessionId INT NULL,
                        ProductId INT NULL,
                        ProductName VARCHAR(150) NOT NULL,
                        ItemType VARCHAR(30) NOT NULL DEFAULT 'DRINK',
                        ImageUrl VARCHAR(500) NOT NULL DEFAULT '',
                        Size VARCHAR(30) NOT NULL DEFAULT 'M',
                        SugarLevel VARCHAR(30) NOT NULL DEFAULT '50%',
                        IceLevel VARCHAR(30) NOT NULL DEFAULT '70%',
                        SpicyLevel VARCHAR(50) NOT NULL DEFAULT 'Không cay',
                        DippingSauce VARCHAR(100) NOT NULL DEFAULT 'Tương ớt',
                        PortionSize VARCHAR(50) NOT NULL DEFAULT 'Tiêu chuẩn',
                        UnitPrice DECIMAL(12,2) NOT NULL DEFAULT 0,
                        Quantity INT NOT NULL DEFAULT 1,
                        TotalPrice DECIMAL(12,2) NOT NULL DEFAULT 0,
                        IsCustomDIY TINYINT(1) NOT NULL DEFAULT 0,
                        CustomNotes VARCHAR(500) NOT NULL DEFAULT '',
                        ToppingsJson TEXT NOT NULL,
                        CreatedAt DATETIME NOT NULL
                    );
                ");
            }
        }
        catch
        {
            // Safe fallback
        }

        try
        {
            if (context.Database.IsSqlite())
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS PaymentTransactions (
                        Id INTEGER PRIMARY KEY AUTOINCREMENT,
                        OrderId INTEGER NOT NULL,
                        UserId INTEGER NULL,
                        MomoOrderId TEXT NOT NULL,
                        RequestId TEXT NOT NULL,
                        TransactionId TEXT NOT NULL DEFAULT '',
                        PaymentMethod TEXT NOT NULL DEFAULT 'MOMO',
                        Amount NUMERIC NOT NULL,
                        PaymentStatus TEXT NOT NULL DEFAULT 'Pending',
                        PayUrl TEXT NOT NULL DEFAULT '',
                        QrCodeUrl TEXT NOT NULL DEFAULT '',
                        Deeplink TEXT NOT NULL DEFAULT '',
                        CreatedAt TEXT NOT NULL,
                        PaymentExpiresAt TEXT NOT NULL,
                        PaidAt TEXT NULL,
                        TransactionResponse TEXT NOT NULL DEFAULT '',
                        FOREIGN KEY (OrderId) REFERENCES Orders(Id) ON DELETE CASCADE
                    );
                    CREATE TABLE IF NOT EXISTS ProductReviews (
                        Id INTEGER PRIMARY KEY AUTOINCREMENT,
                        ProductId INTEGER NOT NULL,
                        UserId INTEGER NOT NULL,
                        UserName TEXT NOT NULL,
                        UserAvatar TEXT NULL,
                        Rating INTEGER NOT NULL DEFAULT 5,
                        Verdict TEXT NOT NULL DEFAULT 'Rất ngon',
                        Comment TEXT NOT NULL,
                        IsVerifiedPurchase INTEGER NOT NULL DEFAULT 1,
                        CreatedAt TEXT NOT NULL
                    );
                ");
            }
            else
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS PaymentTransactions (
                        Id INT AUTO_INCREMENT PRIMARY KEY,
                        OrderId INT NOT NULL,
                        UserId INT NULL,
                        MomoOrderId VARCHAR(100) NOT NULL,
                        RequestId VARCHAR(100) NOT NULL,
                        TransactionId VARCHAR(100) NOT NULL DEFAULT '',
                        PaymentMethod VARCHAR(30) NOT NULL DEFAULT 'MOMO',
                        Amount DECIMAL(14,2) NOT NULL,
                        PaymentStatus VARCHAR(30) NOT NULL DEFAULT 'Pending',
                        PayUrl TEXT NOT NULL,
                        QrCodeUrl TEXT NOT NULL,
                        Deeplink TEXT NOT NULL,
                        CreatedAt DATETIME NOT NULL,
                        PaymentExpiresAt DATETIME NOT NULL,
                        PaidAt DATETIME NULL,
                        TransactionResponse LONGTEXT NOT NULL
                    );
                    CREATE TABLE IF NOT EXISTS ProductReviews (
                        Id INT AUTO_INCREMENT PRIMARY KEY,
                        ProductId INT NOT NULL,
                        UserId INT NOT NULL,
                        UserName VARCHAR(100) NOT NULL,
                        UserAvatar TEXT NULL,
                        Rating INT NOT NULL DEFAULT 5,
                        Verdict VARCHAR(50) NOT NULL DEFAULT 'Rất ngon',
                        Comment VARCHAR(1000) NOT NULL,
                        IsVerifiedPurchase TINYINT(1) NOT NULL DEFAULT 1,
                        CreatedAt DATETIME NOT NULL
                    );
                ");
            }
        }
        catch
        {
            // Table creation fallback
        }

        if (context.Users.Any())
        {
            if (!context.Users.Any(u => u.Email == "quay@milkyverse.com"))
            {
                context.Users.Add(new User
                {
                    FullName = "Nguyễn Thu Ngân (Phục vụ tại quầy)",
                    Email = "quay@milkyverse.com",
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword("Staff@123"),
                    PhoneNumber = "0908889999",
                    Address = "Chi nhánh MilkyVerse Quận 1, TP.HCM",
                    Role = "Staff",
                    AvatarUrl = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
                    IsActive = true,
                    IsEmailVerified = true,
                    CreatedAt = DateTime.UtcNow
                });
            }
            if (!context.Promotions.Any(p => p.Code == "MK2095F54" || p.Code == "#MK2095F54"))
            {
                context.Promotions.Add(new Promotion
                {
                    Code = "#MK2095F54",
                    Description = "Voucher ưu đãi tri ân khách hàng MilkyVerse - Giảm ngay 25.000đ",
                    DiscountPercent = 0,
                    DiscountAmount = 25000,
                    MinOrderValue = 40000,
                    MaxUsage = 10000,
                    UsedCount = 0,
                    StartDate = DateTime.UtcNow.AddDays(-30),
                    EndDate = DateTime.UtcNow.AddYears(1),
                    IsActive = true
                });
            }
            await context.SaveChangesAsync();
            await PurgeFoodDataAsync(context);
            return; // DB has been seeded
        }

        // ==========================================
        // 1. USERS & ROLES
        // ==========================================
        var admin = new User
        {
            FullName = "Quáº£n trá»‹ viÃªn MilkyVerse",
            Email = "admin@milkyverse.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@123"),
            PhoneNumber = "0901234567",
            Address = "Sá»‘ 1 ÄÆ°á»ng ThiÃªn HÃ , Quáº­n 1, TP.HCM",
            Role = "Admin",
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };

        var manager = new User
        {
            FullName = "LÃª Quáº£n LÃ½ (Cá»­a hÃ ng trÆ°á»Ÿng)",
            Email = "manager@milkyverse.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Manager@123"),
            PhoneNumber = "0903334455",
            Address = "Sá»‘ 88 ÄÆ°á»ng VÅ© Trá»¥, Quáº­n 1, TP.HCM",
            Role = "Manager",
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };

        var staff = new User
        {
            FullName = "Nguyá»…n Barista & Báº¿p (NhÃ¢n viÃªn quáº§y)",
            Email = "staff@milkyverse.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Staff@123"),
            PhoneNumber = "0909876543",
            Address = "Chi nhÃ¡nh MilkyVerse Quáº­n 3, TP.HCM",
            Role = "Staff",
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };

        var warehouse = new User
        {
            FullName = "Pháº¡m Thá»§ Kho (Quáº£n lÃ½ kho & FEFO)",
            Email = "warehouse@milkyverse.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Warehouse@123"),
            PhoneNumber = "0911223344",
            Address = "Kho Tá»•ng MilkyVerse, BÃ¬nh Tháº¡nh, TP.HCM",
            Role = "WarehouseStaff",
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };

        var shipper = new User
        {
            FullName = "HoÃ ng Giao HÃ ng (Shipper MilkyVerse)",
            Email = "shipper@milkyverse.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Shipper@123"),
            PhoneNumber = "0977889900",
            Address = "Äá»™i Giao Váº­n MilkyVerse Galaxy Express",
            Role = "DeliveryStaff",
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };

        var customer = new User
        {
            FullName = "Tráº§n Báº£o Ngá»c (KhÃ¡ch VIP)",
            Email = "khachhang@milkyverse.com",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Customer@123"),
            PhoneNumber = "0988776655",
            Address = "123 ÄÆ°á»ng Sá»¯a TÆ°Æ¡i, PhÆ°á»ng Báº¿n NghÃ©, Quáº­n 1, TP.HCM",
            Role = "Customer",
            IsActive = true,
            IsEmailVerified = true,
            CreatedAt = DateTime.UtcNow
        };

        context.Users.AddRange(admin, manager, staff, warehouse, shipper, customer);
        await context.SaveChangesAsync();

        // ==========================================
        // 2. CATEGORIES (DRINKS + 10 FOOD CATEGORIES + COMBOS)
        // ==========================================
        // Drinks (11 Drink Categories)
        var catClassic = new Category
        {
            Name = "TrÃ  Sá»¯a Truyá»n Thá»‘ng",
            Slug = "tra-sua-truyen-thong",
            CategoryType = "DRINK",
            Description = "HÆ°Æ¡ng vá»‹ trÃ  sá»¯a cá»• Ä‘iá»ƒn Ä‘áº­m Ä‘Ã  tá»« lÃ¡ há»“ng trÃ  tuyá»ƒn chá»n vÃ  sá»¯a bÃ©o ngáº­y chuáº©n vá»‹ ÄÃ i Loan.",
            ImageUrl = "/images/products/tra-sua-truyen-thong.jpeg",
            DisplayOrder = 1,
            IsActive = true
        };

        var catFruit = new Category
        {
            Name = "TrÃ  TrÃ¡i CÃ¢y",
            Slug = "tra-trai-cay",
            CategoryType = "DRINK",
            Description = "Thanh mÃ¡t giáº£i nhiá»‡t vá»›i 100% trÃ¡i cÃ¢y nhiá»‡t Ä‘á»›i tÆ°Æ¡i ngon tá»± nhiÃªn giÃ u vitamin.",
            ImageUrl = "/images/products/tra-dao-cam-sa.jpeg",
            DisplayOrder = 2,
            IsActive = true
        };

        var catPureTea = new Category
        {
            Name = "TrÃ  NguyÃªn Cháº¥t & TrÃ  Pha Vá»‹",
            Slug = "tra-nguyen-chat-pha-vi",
            CategoryType = "DRINK",
            Description = "ThÆ°á»Ÿng thá»©c cá»‘t trÃ  má»™c thanh khiáº¿t tuyá»ƒn chá»n tá»« nhá»¯ng Ä‘á»“i trÃ  danh tiáº¿ng vÃ  cÃ¡c biáº¿n táº¥u pha vá»‹ má»™c máº¡c.",
            ImageUrl = "/images/products/tra-o-long.jpeg",
            DisplayOrder = 3,
            IsActive = true
        };

        var catCheese = new Category
        {
            Name = "TrÃ  Macchiato & Kem Cheese",
            Slug = "tra-macchiato-kem-cheese",
            CategoryType = "DRINK",
            Description = "Lá»›p kem sá»¯a phÃ´ mai Anchor bá»“ng bá»nh bÃ©o máº·n sÃ¡nh má»‹n káº¿t há»£p ná»n trÃ  háº£o háº¡ng thÆ¡m mÃ¡t.",
            ImageUrl = "/images/products/tra-o-long-kem-cheese.jpeg",
            DisplayOrder = 4,
            IsActive = true
        };

        var catFreshMilkDrink = new Category
        {
            Name = "Sá»¯a TÆ°Æ¡i & Äá»“ Uá»‘ng Sá»¯a",
            Slug = "sua-tuoi-do-uong-sua",
            CategoryType = "DRINK",
            Description = "Sá»¯a tÆ°Æ¡i thanh trÃ¹ng ÄÃ  Láº¡t nguyÃªn cháº¥t 100% bÃ©o ngáº­y tá»± nhiÃªn káº¿t há»£p cÃ¡c nguyÃªn liá»‡u thÆ°á»£ng háº¡ng.",
            ImageUrl = "/images/products/sua-tuoi-tran-chau-duong-den.jpeg",
            DisplayOrder = 5,
            IsActive = true
        };

        var catMatchaCacao = new Category
        {
            Name = "Matcha & Äá»“ Uá»‘ng Cacao",
            Slug = "matcha-cacao",
            CategoryType = "DRINK",
            Description = "Nghá»‡ thuáº­t pha cháº¿ bá»™t trÃ  xanh Uji Nháº­t Báº£n vÃ  cacao nguyÃªn cháº¥t thÆ¡m lá»«ng ná»“ng nÃ n.",
            ImageUrl = "/images/products/matcha-latte.jpeg",
            DisplayOrder = 6,
            IsActive = true
        };

        var catFrappeIceBlended = new Category
        {
            Name = "Frappe & Äá»“ Uá»‘ng ÄÃ¡ Xay",
            Slug = "frappe-da-xay",
            CategoryType = "DRINK",
            Description = "Thá»©c uá»‘ng Ä‘Ã¡ xay tuyáº¿t sÃ¡nh má»‹n mÃ¡t láº¡nh, phá»§ kem whipping bÃ©o ngáº­y bá»“ng bá»nh phong cÃ¡ch hiá»‡n Ä‘áº¡i.",
            ImageUrl = "/images/products/matcha-da-xay-frappe.jpeg",
            DisplayOrder = 7,
            IsActive = true
        };

        var catFruitJuice = new Category
        {
            Name = "NÆ°á»›c Ã‰p TrÃ¡i CÃ¢y",
            Slug = "nuoc-ep-trai-cay",
            CategoryType = "DRINK",
            Description = "100% nÆ°á»›c Ã©p nguyÃªn cháº¥t tá»« hoa quáº£ tÆ°Æ¡i há»¯u cÆ¡, khÃ´ng thÃªm Ä‘Æ°á»ng hÃ³a há»c, thanh lá»c cÆ¡ thá»ƒ.",
            ImageUrl = "/images/products/nuoc-ep-cam.jpeg",
            DisplayOrder = 8,
            IsActive = true
        };

        var catSodaGas = new Category
        {
            Name = "Soda & Äá»“ Uá»‘ng CÃ³ Gas",
            Slug = "soda-do-uong-co-gas",
            CategoryType = "DRINK",
            Description = "Soda bá»t ga sáº£ng khoÃ¡i káº¿t há»£p siro trÃ¡i cÃ¢y nháº­p kháº©u vÃ  lÃ¡ báº¡c hÃ  mÃ¡t láº¡nh xua tan náº¯ng hÃ¨.",
            ImageUrl = "/images/products/soda-chanh.jpeg",
            DisplayOrder = 9,
            IsActive = true
        };

        var catLemonRefreshment = new Category
        {
            Name = "NÆ°á»›c Chanh & Äá»“ Uá»‘ng Giáº£i KhÃ¡t",
            Slug = "nuoc-chanh-giai-khat",
            CategoryType = "DRINK",
            Description = "CÃ¡c mÃ³n nÆ°á»›c giáº£i khÃ¡t dÃ¢n dÃ£ má»™c máº¡c tá»« chanh tÆ°Æ¡i, táº¯c, mÆ¡, sáº¥u, dá»«a xiÃªm tá»± nhiÃªn mÃ¡t ruá»™t.",
            ImageUrl = "/images/products/chanh-mat-ong.jpeg",
            DisplayOrder = 10,
            IsActive = true
        };

        var catCoffee = new Category
        {
            Name = "CÃ  PhÃª & Äá»“ Uá»‘ng Bá»• Sung",
            Slug = "ca-phe-do-uong-bo-sung",
            CategoryType = "DRINK",
            Description = "Háº¡t cÃ  phÃª Robusta BuÃ´n Ma Thuá»™t & Arabica Cáº§u Äáº¥t phá»‘i trá»™n tinh táº¿, Ä‘Ã¡nh thá»©c má»i nguá»“n cáº£m há»©ng.",
            ImageUrl = "/images/products/ca-phe-den.jpeg",
            DisplayOrder = 11,
            IsActive = true
        };

        var catOolong = new Category
        {
            Name = "TrÃ  Sá»¯a Oolong & Rang",
            Slug = "tra-sua-oolong-rang",
            CategoryType = "DRINK",
            Description = "Háº­u vá»‹ sÃ¢u láº¯ng, thÆ¡m ná»“ng khÃ³i gá»— vÃ  trÃ  Ã´ long thÆ°á»£ng háº¡ng tá»« cao nguyÃªn.",
            ImageUrl = "/images/products/tra-o-long-kem-cheese.jpeg",
            DisplayOrder = 12,
            IsActive = true
        };

        context.Categories.AddRange(
            catClassic, catFruit, catPureTea, catCheese, catFreshMilkDrink,
            catMatchaCacao, catFrappeIceBlended, catFruitJuice, catSodaGas,
            catLemonRefreshment, catCoffee, catOolong
        );
        await context.SaveChangesAsync();

        // ==========================================
        // 3. INGREDIENTS (DRINK & FOOD & WAREHOUSE)
        // ==========================================
        var ingBlackTea = new Ingredient { Name = "Cá»‘t Há»“ng TrÃ  Ceylon", Unit = "ml", CurrentStock = 25000, MinAlertThreshold = 3000, UnitCost = 30, CategoryType = "BEVERAGE" };
        var ingGreenTea = new Ingredient { Name = "Cá»‘t Lá»¥c TrÃ  LÃ i", Unit = "ml", CurrentStock = 20000, MinAlertThreshold = 3000, UnitCost = 35, CategoryType = "BEVERAGE" };
        var ingOolongTea = new Ingredient { Name = "Cá»‘t Ã” Long Rang KhÃ³i", Unit = "ml", CurrentStock = 18000, MinAlertThreshold = 2500, UnitCost = 45, CategoryType = "BEVERAGE" };
        var ingFreshMilk = new Ingredient { Name = "Sá»¯a TÆ°Æ¡i Thanh TrÃ¹ng Dalat", Unit = "ml", CurrentStock = 30000, MinAlertThreshold = 5000, UnitCost = 28, CategoryType = "BEVERAGE" };
        var ingSugarSyrup = new Ingredient { Name = "NÆ°á»›c ÄÆ°á»ng MÃ­a Tá»± NhiÃªn", Unit = "ml", CurrentStock = 40000, MinAlertThreshold = 5000, UnitCost = 15, CategoryType = "BEVERAGE" };
        var ingPearl = new Ingredient { Name = "TrÃ¢n ChÃ¢u Äen HoÃ ng Kim", Unit = "g", CurrentStock = 15000, MinAlertThreshold = 2000, UnitCost = 50, CategoryType = "BEVERAGE" };
        var ingWhitePearl = new Ingredient { Name = "TrÃ¢n ChÃ¢u Tráº¯ng 3Q GiÃ²n", Unit = "g", CurrentStock = 12000, MinAlertThreshold = 1500, UnitCost = 65, CategoryType = "BEVERAGE" };
        var ingCheeseFoam = new Ingredient { Name = "Kem PhÃ´ Mai Cheese Foam", Unit = "g", CurrentStock = 8000, MinAlertThreshold = 1000, UnitCost = 110, CategoryType = "BEVERAGE" };

        context.Ingredients.AddRange(
            ingBlackTea, ingGreenTea, ingOolongTea, ingFreshMilk, ingSugarSyrup, ingPearl, ingWhitePearl, ingCheeseFoam
        );
        await context.SaveChangesAsync();

        // ==========================================
        // 4. TOPPINGS (DRINKS & FOOD: 20 DRINK TOPPINGS + FOOD TOPPINGS)
        // ==========================================
        var topPearl = new Topping { IngredientId = ingPearl.Id, Name = "TrÃ¢n chÃ¢u hoÃ ng kim", Price = 10000, PortionAmount = 45, IsAvailable = true };
        var topWhitePearl = new Topping { IngredientId = ingPearl.Id, Name = "TrÃ¢n chÃ¢u tráº¯ng", Price = 10000, PortionAmount = 45, IsAvailable = true };
        var topBlackPearl = new Topping { IngredientId = ingPearl.Id, Name = "TrÃ¢n chÃ¢u Ä‘en", Price = 8000, PortionAmount = 45, IsAvailable = true };
        var topBrownSugarPearl = new Topping { IngredientId = ingPearl.Id, Name = "TrÃ¢n chÃ¢u Ä‘Æ°á»ng Ä‘en", Price = 10000, PortionAmount = 50, IsAvailable = true };
        var topMiniPearl = new Topping { IngredientId = ingPearl.Id, Name = "TrÃ¢n chÃ¢u mini", Price = 8000, PortionAmount = 40, IsAvailable = true };
        var topEggPudding = new Topping { IngredientId = ingPearl.Id, Name = "Pudding trá»©ng", Price = 10000, PortionAmount = 60, IsAvailable = true };
        var topChocoPudding = new Topping { IngredientId = ingPearl.Id, Name = "Pudding socola", Price = 10000, PortionAmount = 60, IsAvailable = true };
        var topFruitJelly = new Topping { IngredientId = ingPearl.Id, Name = "Tháº¡ch trÃ¡i cÃ¢y", Price = 8000, PortionAmount = 45, IsAvailable = true };
        var topCoconutJelly = new Topping { IngredientId = ingPearl.Id, Name = "Tháº¡ch dá»«a", Price = 8000, PortionAmount = 45, IsAvailable = true };
        var topCoffeeJelly = new Topping { IngredientId = ingPearl.Id, Name = "Tháº¡ch cÃ  phÃª", Price = 8000, PortionAmount = 45, IsAvailable = true };
        var topAloeJelly = new Topping { IngredientId = ingPearl.Id, Name = "Tháº¡ch nha Ä‘am", Price = 8000, PortionAmount = 50, IsAvailable = true };
        var topCheeseJelly = new Topping { IngredientId = ingPearl.Id, Name = "Tháº¡ch phÃ´ mai", Price = 12000, PortionAmount = 40, IsAvailable = true };
        var topFlan = new Topping { IngredientId = ingPearl.Id, Name = "Flan", Price = 12000, PortionAmount = 70, IsAvailable = true };
        var topRedBean = new Topping { IngredientId = ingPearl.Id, Name = "Äáº­u Ä‘á»", Price = 8000, PortionAmount = 45, IsAvailable = true };
        var topCrystalBobas = new Topping { IngredientId = ingPearl.Id, Name = "Háº¡t thá»§y tinh", Price = 10000, PortionAmount = 45, IsAvailable = true };
        var topCheeseFoam = new Topping { IngredientId = ingPearl.Id, Name = "Kem cheese", Price = 15000, PortionAmount = 50, IsAvailable = true };
        var topEggCream = new Topping { IngredientId = ingPearl.Id, Name = "Kem trá»©ng", Price = 15000, PortionAmount = 50, IsAvailable = true };
        var topSaltCream = new Topping { IngredientId = ingPearl.Id, Name = "Kem muá»‘i", Price = 15000, PortionAmount = 50, IsAvailable = true };
        var topOreoCrushed = new Topping { IngredientId = ingPearl.Id, Name = "Oreo nghiá»n", Price = 8000, PortionAmount = 30, IsAvailable = true };
        var topGrassJelly = new Topping { IngredientId = ingPearl.Id, Name = "SÆ°Æ¡ng sÃ¡o", Price = 8000, PortionAmount = 45, IsAvailable = true };

        context.Toppings.AddRange(topPearl, topWhitePearl, topBlackPearl, topBrownSugarPearl, topMiniPearl, topEggPudding, topChocoPudding, topFruitJelly, topCoconutJelly, topCoffeeJelly, topAloeJelly, topCheeseJelly, topFlan, topRedBean, topCrystalBobas, topCheeseFoam, topEggCream, topSaltCream, topOreoCrushed, topGrassJelly);
        await context.SaveChangesAsync();

        // ==========================================
        // 5. PRODUCTS (DRINKS + 10 FOOD CATEGORIES + COMBOS)
        // ==========================================
        var products = new List<Product>();

        // --- 5.1 Complete 163 Drink Products ---
        // --- 5.1.1 TrÃ  Sá»¯a Truyá»n Thá»‘ng ---
        var p1 = new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a truyá»n thá»‘ng",
            Slug = "tra-sua-truyen-thong",
            ProductType = "DRINK",
            Description = "Cá»‘t há»“ng trÃ  háº£o háº¡ng hÃ²a quyá»‡n sá»¯a tÆ°Æ¡i thanh trÃ¹ng chuáº©n vá»‹ nguyÃªn báº£n.",
            BasePrice = 40000,
            ImageUrl = "/images/products/tra-sua-truyen-thong.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        };
        products.Add(p1);
        var p2 = new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a trÃ¢n chÃ¢u Ä‘en",
            Slug = "tra-sua-tran-chau-den",
            ProductType = "DRINK",
            Description = "TrÃ  sá»¯a truyá»n thá»‘ng Ä‘áº­m vá»‹ káº¿t há»£p trÃ¢n chÃ¢u Ä‘en dai giÃ²n sáº§n sáº­t náº¥u máº­t mÃ­a.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-sua-tran-chau-den.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        };
        products.Add(p2);
        var p3 = new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a trÃ¢n chÃ¢u tráº¯ng",
            Slug = "tra-sua-tran-chau-trang",
            ProductType = "DRINK",
            Description = "TrÃ  sá»¯a thÆ¡m bÃ©o kÃ¨m trÃ¢n chÃ¢u 3Q tráº¯ng ngá»c trai giÃ²n tan thanh nhiá»‡t.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-sua-tran-chau-trang.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        };
        products.Add(p3);
        var p4 = new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a trÃ¢n chÃ¢u hoÃ ng kim",
            Slug = "tra-sua-tran-chau-hoang-kim",
            ProductType = "DRINK",
            Description = "TrÃ¢n chÃ¢u hoÃ ng kim náº¥u Ä‘Æ°á»ng nÃ¢u sÃ¡nh Ã³ng, thÆ¡m dáº»o Ä‘áº·c trÆ°ng cá»§a MilkyVerse.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-tran-chau-hoang-kim.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        };
        products.Add(p4);
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a Ä‘Æ°á»ng Ä‘en",
            Slug = "tra-sua-duong-den",
            ProductType = "DRINK",
            Description = "Vá»‹ ngá»t dá»‹u thÆ¡m ná»“ng cá»§a máº­t mÃ­a Ä‘Æ°á»ng Ä‘en cÃ´ Ä‘áº·c thá»§ cÃ´ng.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-sua-duong-den.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a trÃ¢n chÃ¢u Ä‘Æ°á»ng Ä‘en",
            Slug = "tra-sua-tran-chau-duong-den",
            ProductType = "DRINK",
            Description = "Sá»± káº¿t há»£p kinh Ä‘iá»ƒn giá»¯a sá»¯a trÃ  Ä‘áº­m Ä‘Ã  vÃ  dÃ²ng trÃ¢n chÃ¢u Ä‘Æ°á»ng Ä‘en nÃ³ng dáº»o.",
            BasePrice = 50000,
            ImageUrl = "/images/products/tra-sua-tran-chau-duong-den.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a khoai mÃ´n",
            Slug = "tra-sua-khoai-mon",
            ProductType = "DRINK",
            Description = "Vá»‹ khoai mÃ´n bÃ¹i bÃ©o tá»± nhiÃªn, mÃ u tÃ­m pastel ngá»t ngÃ o quyáº¿n rÅ©.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-khoai-mon.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a matcha",
            Slug = "tra-sua-matcha",
            ProductType = "DRINK",
            Description = "Bá»™t trÃ  xanh Uji Nháº­t Báº£n nguyÃªn cháº¥t thÆ¡m thanh mÃ¡t, cÃ¢n báº±ng vá»‹ chÃ¡t nháº¹.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-matcha.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a socola",
            Slug = "tra-sua-socola",
            ProductType = "DRINK",
            Description = "Socola Ä‘en nguyÃªn cháº¥t Ä‘áº¯ng nháº¹ hÃ²a quyá»‡n cá»‘t sá»¯a ngá»t ngÃ o sÃ¡nh má»‹n.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-socola.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a cacao",
            Slug = "tra-sua-cacao",
            ProductType = "DRINK",
            Description = "Cacao Báº¿n Tre nguyÃªn cháº¥t thÆ¡m lá»«ng ná»“ng nÃ n, Ä‘áº­m Ä‘Ã  vá»‹ truyá»n thá»‘ng.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-cacao.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a dÃ¢u",
            Slug = "tra-sua-dau",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng dÃ¢u tÃ¢y ÄÃ  Láº¡t tÆ°Æ¡i má»›i hÃ²a tan trong cá»‘t trÃ  sá»¯a thÆ¡m mÃ¡t.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-dau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a caramel",
            Slug = "tra-sua-caramel",
            ProductType = "DRINK",
            Description = "Sá»‘t caramel náº¥u thá»§ cÃ´ng thÆ¡m ngáº­y mÃ¹i bÆ¡ Ä‘Æ°á»ng chÃ¡y cuá»‘n hÃºt.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-caramel.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a báº¡c hÃ ",
            Slug = "tra-sua-bac-ha",
            ProductType = "DRINK",
            Description = "Vá»‹ the mÃ¡t sáº£ng khoÃ¡i cá»§a lÃ¡ báº¡c hÃ  bá»«ng tá»‰nh má»i giÃ¡c quan.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-sua-bac-ha.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a háº¡nh nhÃ¢n",
            Slug = "tra-sua-hanh-nhan",
            ProductType = "DRINK",
            Description = "Háº¡nh nhÃ¢n nÆ°á»›ng thÆ¡m bÃ¹i Ä‘áº·c trÆ°ng phong cÃ¡ch phÆ°Æ¡ng TÃ¢y.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-hanh-nhan.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a ThÃ¡i xanh",
            Slug = "tra-sua-thai-xanh",
            ProductType = "DRINK",
            Description = "LÃ¡ trÃ  ThÃ¡i xanh thÆ¡m mÃ¡t, mÃ u xanh ngá»c bÃ­ch báº¯t máº¯t giáº£i nhiá»‡t sáº£ng khoÃ¡i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-sua-thai-xanh.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a ThÃ¡i Ä‘á»",
            Slug = "tra-sua-thai-do",
            ProductType = "DRINK",
            Description = "TrÃ  ThÃ¡i Ä‘á» truyá»n thá»‘ng thÆ¡m ná»“ng tháº£o má»™c, vá»‹ ngá»t bÃ©o Ä‘áº­m sÃ¢u.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-sua-thai-do.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a Oreo",
            Slug = "tra-sua-oreo",
            ProductType = "DRINK",
            Description = "TrÃ  sá»¯a bÃ©o ngáº­y ráº¯c vá»¥n bÃ¡nh quy Oreo giÃ²n rá»¥m thÆ¡m ngon khÃ³ cÆ°á»¡ng.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-sua-oreo.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a tiramisu",
            Slug = "tra-sua-tiramisu",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng vá»‹ bÃ¡nh Tiramisu trá»© danh nÆ°á»›c Ã hÃ²a quyá»‡n lá»›p kem mascarpone bÃ©o ngáº­y.",
            BasePrice = 55000,
            ImageUrl = "/images/products/tra-sua-tiramisu.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a kem cheese",
            Slug = "tra-sua-kem-cheese",
            ProductType = "DRINK",
            Description = "Lá»›p cheese foam bá»“ng bá»nh bÃ©o máº·n phá»§ trÃªn ná»n trÃ  sá»¯a truyá»n thá»‘ng.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-sua-kem-cheese.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a kem trá»©ng",
            Slug = "tra-sua-kem-trung",
            ProductType = "DRINK",
            Description = "Kem trá»©ng vÃ ng Ã³ng nÆ°á»›ng khÃ² máº·t thÆ¡m lá»«ng bÃ©o ngáº­y ngá»t ngÃ o.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-sua-kem-trung.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a kem muá»‘i",
            Slug = "tra-sua-kem-muoi",
            ProductType = "DRINK",
            Description = "Lá»›p kem muá»‘i biá»ƒn sÃ¡nh má»‹n Ä‘áº­m vá»‹ máº·n ngá»t hÃ i hÃ²a Ä‘á»™c Ä‘Ã¡o.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-sua-kem-muoi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a pudding",
            Slug = "tra-sua-pudding",
            ProductType = "DRINK",
            Description = "Pudding trá»©ng tÆ°Æ¡i má»m má»‹n tan ngay Ä‘áº§u lÆ°á»¡i káº¿t há»£p trÃ  sá»¯a Ãªm dá»‹u.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-sua-pudding.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a flan",
            Slug = "tra-sua-flan",
            ProductType = "DRINK",
            Description = "BÃ¡nh flan caramen bÃ©o ngáº­y má»m mÆ°á»£t nguyÃªn chiáº¿c tháº£ trong ly trÃ  sá»¯a.",
            BasePrice = 50000,
            ImageUrl = "/images/products/tra-sua-flan.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a tháº¡ch trÃ¡i cÃ¢y",
            Slug = "tra-sua-thach-trai-cay",
            ProductType = "DRINK",
            Description = "Tháº¡ch trÃ¡i cÃ¢y cáº§u vá»“ng giÃ²n dai thanh mÃ¡t giáº£i nhiá»‡t mÃ¹a hÃ¨.",
            BasePrice = 46000,
            ImageUrl = "/images/products/tra-sua-thach-trai-cay.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catClassic.Id,
            Name = "TrÃ  sá»¯a nhiá»u topping",
            Slug = "tra-sua-nhieu-topping",
            ProductType = "DRINK",
            Description = "Bá»¯a tiá»‡c topping thá»‹nh soáº¡n: trÃ¢n chÃ¢u Ä‘en, tháº¡ch 3Q, pudding trá»©ng vÃ  sÆ°Æ¡ng sÃ¡o.",
            BasePrice = 58000,
            ImageUrl = "/images/products/tra-sua-nhieu-topping.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.2 TrÃ  TrÃ¡i CÃ¢y ---
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  Ä‘Ã o cam sáº£",
            Slug = "tra-dao-cam-sa",
            ProductType = "DRINK",
            Description = "Thá»©c uá»‘ng quá»‘c dÃ¢n: ÄÃ o miáº¿ng giÃ²n rá»¥m, cam vÃ ng má»ng nÆ°á»›c vÃ  hÆ°Æ¡ng sáº£ áº¥m ná»“ng.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-dao-cam-sa.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  váº£i",
            Slug = "tra-vai",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng váº£i thiá»u ngá»t ngÃ o thanh khiáº¿t káº¿t há»£p ná»n lá»¥c trÃ  lÃ i thanh tao.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-vai.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  chanh dÃ¢y",
            Slug = "tra-chanh-day",
            ProductType = "DRINK",
            Description = "Vá»‹ chua ngá»t thanh thoÃ¡t cá»§a chanh dÃ¢y tÆ°Æ¡i nguyÃªn háº¡t bá»«ng tá»‰nh nÄƒng lÆ°á»£ng.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-chanh-day.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  dÃ¢u tÃ¢y",
            Slug = "tra-dau-tay",
            ProductType = "DRINK",
            Description = "DÃ¢u tÃ¢y tÆ°Æ¡i ngÃ o Ä‘Æ°á»ng thÆ¡m phá»©c, mÃ u Ä‘á» há»“ng rá»±c rá»¡ báº¯t máº¯t.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-dau-tay.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  xoÃ i",
            Slug = "tra-xoai",
            ProductType = "DRINK",
            Description = "XoÃ i cÃ¡t chÃ­n má»ng ngá»t thÆ¡m nhiá»‡t Ä‘á»›i hÃ²a cÃ¹ng trÃ  xanh thanh mÃ¡t.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-xoai.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  táº¯c",
            Slug = "tra-tac",
            ProductType = "DRINK",
            Description = "TrÃ  táº¯c truyá»n thá»‘ng chua chua ngá»t ngá»t, giáº£i khÃ¡t tá»©c thÃ¬ ngÃ y náº¯ng nÃ³ng.",
            BasePrice = 35000,
            ImageUrl = "/images/products/tra-tac.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  cam chanh",
            Slug = "tra-cam-chanh",
            ProductType = "DRINK",
            Description = "Sá»± káº¿t há»£p vitamin C dá»“i dÃ o tá»« cam vÃ ng vÃ  chanh tÆ°Æ¡i mÃ¡t lÃ nh.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-cam-chanh.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  dÆ°a háº¥u",
            Slug = "tra-dua-hau",
            ProductType = "DRINK",
            Description = "NÆ°á»›c Ã©p dÆ°a háº¥u Ä‘á» má»ng ngá»t mÃ¡t tá»± nhiÃªn pha trÃªn ná»n lá»¥c trÃ .",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-dua-hau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  á»•i há»“ng",
            Slug = "tra-oi-hong",
            ProductType = "DRINK",
            Description = "á»”i há»“ng xÃ¡ lá»‹ thÆ¡m lá»«ng hÆ°Æ¡ng hoa, vá»‹ ngá»t thanh lÆ°u luyáº¿n khÃ³ quÃªn.",
            BasePrice = 46000,
            ImageUrl = "/images/products/tra-oi-hong.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  dá»©a",
            Slug = "tra-dua",
            ProductType = "DRINK",
            Description = "Dá»©a nhiá»‡t Ä‘á»›i thÆ¡m ngá»t dá»‹u káº¿t há»£p trÃ  xanh mÃ¡t rÆ°á»£i sáº£ng khoÃ¡i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-dua.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  kiwi",
            Slug = "tra-kiwi",
            ProductType = "DRINK",
            Description = "Kiwi xanh nháº­p kháº©u má»ng nÆ°á»›c, vá»‹ chua thanh giÃ u dÆ°á»¡ng cháº¥t vÃ  cháº¥t xÆ¡.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-kiwi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  tÃ¡o xanh",
            Slug = "tra-tao-xanh",
            ProductType = "DRINK",
            Description = "TÃ¡o xanh giÃ²n ngá»t thanh tao, hÆ°Æ¡ng vá»‹ dá»‹u nháº¹ Ãªm Ã¡i.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-tao-xanh.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  nho",
            Slug = "tra-nho",
            ProductType = "DRINK",
            Description = "Nho tÃ­m má»ng nÆ°á»›c, vá»‹ ngá»t dá»‹u vÃ  mÃ u sáº¯c báº¯t máº¯t thanh lá»‹ch.",
            BasePrice = 46000,
            ImageUrl = "/images/products/tra-nho.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  dÃ¢u táº±m",
            Slug = "tra-dau-tam",
            ProductType = "DRINK",
            Description = "DÃ¢u táº±m ÄÃ  Láº¡t chua ngá»t Ä‘áº­m Ä‘Ã , giÃ u cháº¥t chá»‘ng oxy hÃ³a tá»± nhiÃªn.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-dau-tam.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  chanh máº­t ong",
            Slug = "tra-chanh-mat-ong-trai-cay",
            ProductType = "DRINK",
            Description = "Máº­t ong hoa rá»«ng nguyÃªn cháº¥t káº¿t há»£p nÆ°á»›c cá»‘t chanh tÆ°Æ¡i áº¥m Ã¡p dá»‹u cá»• há»ng.",
            BasePrice = 40000,
            ImageUrl = "/images/products/tra-chanh-mat-ong-trai-cay.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  chanh dÃ¢y cam",
            Slug = "tra-chanh-day-cam",
            ProductType = "DRINK",
            Description = "Báº£n hÃ²a táº¥u cam vÃ ng tÆ°Æ¡i vÃ  chanh dÃ¢y chua ngá»t tÆ°Æ¡i mÃ¡t.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-chanh-day-cam.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  nhiá»‡t Ä‘á»›i tháº­p cáº©m",
            Slug = "tra-nhiet-doi-thap-cam",
            ProductType = "DRINK",
            Description = "Ngáº­p trÃ n cÃ¡c lÃ¡t trÃ¡i cÃ¢y tÆ°Æ¡i: cam, dÆ°a háº¥u, tÃ¡o, dÃ¢u tÃ¢y vÃ  chanh dÃ¢y.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-nhiet-doi-thap-cam.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  trÃ¡i cÃ¢y nhiá»‡t Ä‘á»›i",
            Slug = "tra-trai-cay-nhiet-doi",
            ProductType = "DRINK",
            Description = "TrÃ¡i cÃ¢y tuyá»ƒn chá»n tÆ°Æ¡i má»›i má»—i ngÃ y trÃªn ná»n trÃ  Ã´ long thanh nhÃ£.",
            BasePrice = 50000,
            ImageUrl = "/images/products/tra-trai-cay-nhiet-doi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  mÃ£ng cáº§u",
            Slug = "tra-mang-cau",
            ProductType = "DRINK",
            Description = "MÃ£ng cáº§u xiÃªm chua ngá»t dáº»o thÆ¡m, mÃ³n hot trend tÆ°Æ¡i mÃ¡t khÃ³ chá»‘i tá»«.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-mang-cau.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  máº­n",
            Slug = "tra-man",
            ProductType = "DRINK",
            Description = "Máº­n Háº­u ngÃ¢m chua ngá»t Ä‘áº­m Ä‘Ã  phong vá»‹ nÃºi rá»«ng TÃ¢y Báº¯c.",
            BasePrice = 45000,
            ImageUrl = "/images/products/tra-man.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruit.Id,
            Name = "TrÃ  dÆ°a lÆ°á»›i",
            Slug = "tra-dua-luoi",
            ProductType = "DRINK",
            Description = "DÆ°a lÆ°á»›i hoÃ ng kim thÆ¡m dá»‹u, ngá»t lÃ nh thanh mÃ¡t giáº£i nhiá»‡t ngÃ y hÃ¨.",
            BasePrice = 46000,
            ImageUrl = "/images/products/tra-dua-luoi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.3 TrÃ  NguyÃªn Cháº¥t & TrÃ  Pha Vá»‹ ---
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  xanh",
            Slug = "tra-xanh-nguyen-chat",
            ProductType = "DRINK",
            Description = "Lá»¥c trÃ  thÃ¡i nguyÃªn xanh trong thanh khiáº¿t, tiá»n chÃ¡t dá»‹u háº­u ngá»t sÃ¢u.",
            BasePrice = 30000,
            ImageUrl = "/images/products/tra-xanh.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  Ä‘en",
            Slug = "tra-den-nguyen-chat",
            ProductType = "DRINK",
            Description = "Há»“ng trÃ  á»§ men toÃ n pháº§n mÃ u há»• phÃ¡ch Ä‘áº­m Ä‘Ã  hÆ°Æ¡ng hoa cá» khÃ´.",
            BasePrice = 30000,
            ImageUrl = "/images/products/tra-den.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  Ã´ long",
            Slug = "tra-o-long-nguyen-chat",
            ProductType = "DRINK",
            Description = "TrÃ  Ã´ long cao nguyÃªn thÆ¡m hÆ°Æ¡ng hoa má»™c, vá»‹ trÃ  Ä‘áº±m tháº¯m tao nhÃ£.",
            BasePrice = 32000,
            ImageUrl = "/images/products/tra-o-long.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  lÃ i",
            Slug = "tra-lai-nguyen-chat",
            ProductType = "DRINK",
            Description = "Lá»¥c trÃ  Æ°á»›p hoa nhÃ i tá»± nhiÃªn thÆ¡m ngÃ¡t thanh tao thÆ° giÃ£n tinh tháº§n.",
            BasePrice = 30000,
            ImageUrl = "/images/products/tra-lai.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "Há»“ng trÃ ",
            Slug = "hong-tra-nguyen-chat",
            ProductType = "DRINK",
            Description = "Cá»‘t há»“ng trÃ  nguyÃªn báº£n Ä‘áº­m vá»‹ thÃ­ch há»£p thÆ°á»Ÿng thá»©c má»™c hoáº·c thÃªm Ä‘Ã¡.",
            BasePrice = 30000,
            ImageUrl = "/images/products/hong-tra.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "Lá»¥c trÃ ",
            Slug = "luc-tra-nguyen-chat",
            ProductType = "DRINK",
            Description = "Lá»¥c trÃ  non thÆ¡m hÆ°Æ¡ng cá»‘m, vá»‹ thanh mÃ¡t dá»… chá»‹u.",
            BasePrice = 30000,
            ImageUrl = "/images/products/luc-tra.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  nhÃ i máº­t ong",
            Slug = "tra-nhai-mat-ong",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng hoa lÃ i quyá»‡n máº­t ong rá»«ng ngá»t thanh tao nhÃ£.",
            BasePrice = 38000,
            ImageUrl = "/images/products/tra-nhai-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  chanh",
            Slug = "tra-chanh-pho-co",
            ProductType = "DRINK",
            Description = "TrÃ  chanh phá»‘ cá»• truyá»n thá»‘ng Ä‘áº­m Ä‘Ã  chua ngá»t giáº£i khÃ¡t dÃ¢n dÃ£.",
            BasePrice = 32000,
            ImageUrl = "/images/products/tra-chanh.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  chanh máº­t ong",
            Slug = "tra-chanh-mat-ong-pha-vi",
            ProductType = "DRINK",
            Description = "NÆ°á»›c cá»‘t chanh tÆ°Æ¡i hÃ²a máº­t ong hoa cÃ  phÃª thanh khiáº¿t.",
            BasePrice = 38000,
            ImageUrl = "/images/products/tra-chanh-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  gá»«ng máº­t ong",
            Slug = "tra-gung-mat-ong",
            ProductType = "DRINK",
            Description = "Gá»«ng tÆ°Æ¡i Ä‘áº­p dáº­p thÆ¡m cay áº¥m ná»“ng káº¿t há»£p máº­t ong tá»‘t cho sá»©c khá»e.",
            BasePrice = 38000,
            ImageUrl = "/images/products/tra-gung-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  quáº¥t máº­t ong",
            Slug = "tra-quat-mat-ong",
            ProductType = "DRINK",
            Description = "Quáº¥t tÆ°Æ¡i má»ng nÆ°á»›c thÆ¡m tinh dáº§u hÃ²a cÃ¹ng máº­t ong dá»‹u dÃ ng.",
            BasePrice = 38000,
            ImageUrl = "/images/products/tra-quat-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  váº£i lÃ i",
            Slug = "tra-vai-lai",
            ProductType = "DRINK",
            Description = "Lá»¥c trÃ  lÃ i Ãªm dá»‹u káº¿t há»£p hÆ°Æ¡ng váº£i thiá»u ngá»t ngÃ o thanh lá»‹ch.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-vai-lai.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  Ã´ long Ä‘Ã o",
            Slug = "tra-o-long-dao",
            ProductType = "DRINK",
            Description = "TrÃ  Ã´ long nÆ°á»›ng thÆ¡m hÆ°Æ¡ng káº¿t há»£p Ä‘Ã o tÆ°Æ¡i má»ng nÆ°á»›c.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-o-long-dao.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  Ã´ long dÃ¢u",
            Slug = "tra-o-long-dau",
            ProductType = "DRINK",
            Description = "Sá»± gáº·p gá»¡ giá»¯a trÃ  Ã´ long Ä‘áº±m tháº¯m vÃ  dÃ¢u tÃ¢y ngá»t ngÃ o.",
            BasePrice = 42000,
            ImageUrl = "/images/products/tra-o-long-dau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  xanh cam",
            Slug = "tra-xanh-cam",
            ProductType = "DRINK",
            Description = "Lá»¥c trÃ  thanh mÃ¡t phá»‘i tÃ©p cam sÃ nh tÆ°Æ¡i nguyÃªn cháº¥t.",
            BasePrice = 40000,
            ImageUrl = "/images/products/tra-xanh-cam.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  lÃ i táº¯c",
            Slug = "tra-lai-tac",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng thÆ¡m hoa lÃ i Ä‘iá»ƒm xuyáº¿t vá»‹ chua thanh sáº£ng khoÃ¡i cá»§a táº¯c tÆ°Æ¡i.",
            BasePrice = 38000,
            ImageUrl = "/images/products/tra-lai-tac.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catPureTea.Id,
            Name = "TrÃ  atiso Ä‘á»",
            Slug = "tra-atiso-do",
            ProductType = "DRINK",
            Description = "TrÃ  hoa Hibiscus mÃ u Ä‘á» ruby rá»±c rá»¡, vá»‹ chua thanh tá»± nhiÃªn Ä‘áº¹p da.",
            BasePrice = 40000,
            ImageUrl = "/images/products/tra-atiso-do.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.4 TrÃ  Macchiato & Kem Cheese ---
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  xanh macchiato",
            Slug = "tra-xanh-macchiato",
            ProductType = "DRINK",
            Description = "Lá»¥c trÃ  thanh mÃ¡t phá»§ lá»›p kem macchiato tráº¯ng muá»‘t sÃ¡nh má»‹n nhÆ° tuyáº¿t.",
            BasePrice = 48000,
            ImageUrl = "/images/products/tra-xanh-macchiato.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  Ã´ long kem cheese",
            Slug = "tra-o-long-kem-cheese",
            ProductType = "DRINK",
            Description = "TrÃ  Ã´ long thÆ¡m Ä‘áº­m vá»‹ khÃ³i káº¿t há»£p cheese foam phÃ´ mai bÃ©o máº·n tuyá»‡t Ä‘á»‰nh.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-o-long-kem-cheese.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "Há»“ng trÃ  kem muá»‘i",
            Slug = "hong-tra-kem-muoi",
            ProductType = "DRINK",
            Description = "Há»“ng trÃ  Ceylon Ä‘áº­m Ä‘Ã  nÃ¢ng niu bá»Ÿi lá»›p bá»t kem muá»‘i biá»ƒn máº·n mÃ  quyáº¿n rÅ©.",
            BasePrice = 50000,
            ImageUrl = "/images/products/hong-tra-kem-muoi.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  lÃ i kem cheese",
            Slug = "tra-lai-kem-cheese",
            ProductType = "DRINK",
            Description = "Hoa lÃ i thÆ¡m ngÃ¡t dá»‹u dÃ ng hÃ²a trong lá»›p kem phÃ´ mai bÃ©o ngáº­y mÆ°á»£t mÃ .",
            BasePrice = 50000,
            ImageUrl = "/images/products/tra-lai-kem-cheese.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  Ä‘Ã o kem cheese",
            Slug = "tra-dao-kem-cheese",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng Ä‘Ã o ngá»t thÆ¡m thanh thoÃ¡t káº¿t há»£p kem phÃ´ mai thÆ¡m ngáº­y ngáº¥t ngÃ¢y.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-dao-kem-cheese.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  dÃ¢u kem cheese",
            Slug = "tra-dau-kem-cheese",
            ProductType = "DRINK",
            Description = "Vá»‹ chua ngá»t cá»§a dÃ¢u tÃ¢y Ä‘á» má»ng hÃ²a quyá»‡n lá»›p kem bÃ©o máº·n Ä‘á»‰nh cao.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-dau-kem-cheese.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  xoÃ i kem cheese",
            Slug = "tra-xoai-kem-cheese",
            ProductType = "DRINK",
            Description = "XoÃ i chÃ­n vÃ ng Æ°Æ¡m nhiá»‡t Ä‘á»›i cÃ¹ng kem cheese bÃ©o máº·n bá»“ng bá»nh.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-xoai-kem-cheese.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  sá»¯a macchiato",
            Slug = "tra-sua-macchiato",
            ProductType = "DRINK",
            Description = "TrÃ  sá»¯a truyá»n thá»‘ng nhÃ¢n Ä‘Ã´i Ä‘á»™ bÃ©o ngáº­y vá»›i lá»›p kem macchiato Ä‘áº·c cháº¿.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-sua-macchiato.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  Ä‘en kem trá»©ng",
            Slug = "tra-den-kem-trung",
            ProductType = "DRINK",
            Description = "Ná»n trÃ  Ä‘en Ä‘áº­m vá»‹ nÃ¢ng Ä‘á»¡ lá»›p kem trá»©ng vÃ ng nÆ°á»›ng chÃ¡y thÆ¡m phá»©c.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-den-kem-trung.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCheese.Id,
            Name = "TrÃ  Ã´ long kem muá»‘i",
            Slug = "tra-o-long-kem-muoi",
            ProductType = "DRINK",
            Description = "Ã” long cao nguyÃªn thÆ°á»£ng háº¡ng hÃ²a quyá»‡n kem muá»‘i biá»ƒn tinh khiáº¿t.",
            BasePrice = 52000,
            ImageUrl = "/images/products/tra-o-long-kem-muoi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.5 Sá»¯a TÆ°Æ¡i & Äá»“ Uá»‘ng Sá»¯a ---
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i trÃ¢n chÃ¢u Ä‘Æ°á»ng Ä‘en",
            Slug = "sua-tuoi-tran-chau-duong-den",
            ProductType = "DRINK",
            Description = "MÃ³n 'hot trend' vÆ°á»£t thá»i gian: Sá»¯a tÆ°Æ¡i thanh trÃ¹ng láº¡nh cÃ¹ng trÃ¢n chÃ¢u Ä‘Æ°á»ng Ä‘en dáº»o nÃ³ng.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-tran-chau-duong-den.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i Ä‘Æ°á»ng nÃ¢u",
            Slug = "sua-tuoi-duong-nau",
            ProductType = "DRINK",
            Description = "VÃ¢n Ä‘Æ°á»ng nÃ¢u há»• phÃ¡ch quá»‡t thÃ nh ly Ã´m láº¥y dÃ²ng sá»¯a tÆ°Æ¡i thanh mÃ¡t bÃ©o ngáº­y.",
            BasePrice = 45000,
            ImageUrl = "/images/products/sua-tuoi-duong-nau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i matcha",
            Slug = "sua-tuoi-matcha",
            ProductType = "DRINK",
            Description = "Matcha Uji xanh mÆ°á»›t phÃ¢n táº§ng hoÃ n háº£o trÃªn ná»n sá»¯a tÆ°Æ¡i tráº¯ng ngáº§n.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-matcha.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i socola",
            Slug = "sua-tuoi-socola",
            ProductType = "DRINK",
            Description = "Sá»‘t socola Ä‘en sÃ¡nh Ä‘áº­m hÃ²a vÃ o sá»¯a tÆ°Æ¡i bÃ©o thÆ¡m ngá»t lá»‹m tim.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-socola.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i dÃ¢u",
            Slug = "sua-tuoi-dau",
            ProductType = "DRINK",
            Description = "Má»©t dÃ¢u tÃ¢y tÆ°Æ¡i ngÃ o Ä‘Æ°á»ng sÃ¡nh má»‹n káº¿t há»£p sá»¯a tÆ°Æ¡i thanh trÃ¹ng.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-dau.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i khoai mÃ´n",
            Slug = "sua-tuoi-khoai-mon",
            ProductType = "DRINK",
            Description = "Khoai mÃ´n nghiá»n dáº»o bÃ¹i bÃ©o tá»± nhiÃªn hÃ²a trong dÃ²ng sá»¯a thÆ¡m ngon.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-khoai-mon.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i kem cheese",
            Slug = "sua-tuoi-kem-cheese",
            ProductType = "DRINK",
            Description = "Sá»¯a tÆ°Æ¡i mÃ¡t láº¡nh phá»§ lá»›p kem phÃ´ mai bÃ©o máº·n sÃ¡nh má»‹n bá»“ng bá»nh.",
            BasePrice = 52000,
            ImageUrl = "/images/products/sua-tuoi-kem-cheese.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i trÃ¢n chÃ¢u tráº¯ng",
            Slug = "sua-tuoi-tran-chau-trang",
            ProductType = "DRINK",
            Description = "Sá»¯a tÆ°Æ¡i bÃ©o ngá»t thanh tao cÃ¹ng trÃ¢n chÃ¢u ngá»c trai tráº¯ng giÃ²n sáº§n sáº­t.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-tran-chau-trang.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i cacao",
            Slug = "sua-tuoi-cacao",
            ProductType = "DRINK",
            Description = "Cacao nguyÃªn cháº¥t hÃ²a cÃ¹ng sá»¯a tÆ°Æ¡i táº¡o hÆ°Æ¡ng vá»‹ ngá»t Ä‘áº¯ng quyáº¿n rÅ©.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-cacao.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i caramel",
            Slug = "sua-tuoi-caramel",
            ProductType = "DRINK",
            Description = "Caramel náº¥u bÆ¡ Ä‘Æ°á»ng thÆ¡m ná»“ng hÃ²a tan trong sá»¯a tÆ°Æ¡i mÃ¡t lÃ nh.",
            BasePrice = 48000,
            ImageUrl = "/images/products/sua-tuoi-caramel.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFreshMilkDrink.Id,
            Name = "Sá»¯a tÆ°Æ¡i máº­t ong",
            Slug = "sua-tuoi-mat-ong",
            ProductType = "DRINK",
            Description = "Vá»‹ ngá»t thanh khiáº¿t cá»§a máº­t ong hoa rá»«ng nguyÃªn cháº¥t vÃ  sá»¯a tÆ°Æ¡i dinh dÆ°á»¡ng.",
            BasePrice = 42000,
            ImageUrl = "/images/products/sua-tuoi-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.6 Matcha & Äá»“ Uá»‘ng Cacao ---
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha latte",
            Slug = "matcha-latte",
            ProductType = "DRINK",
            Description = "Matcha Uji cao cáº¥p Ä‘Ã¡nh bá»t má»‹n mÃ ng cÃ¹ng sá»¯a tÆ°Æ¡i thanh trÃ¹ng nÃ³ng/Ä‘Ã¡.",
            BasePrice = 48000,
            ImageUrl = "/images/products/matcha-latte.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha latte trÃ¢n chÃ¢u",
            Slug = "matcha-latte-tran-chau",
            ProductType = "DRINK",
            Description = "Matcha latte thÆ¡m thanh káº¿t há»£p trÃ¢n chÃ¢u hoÃ ng kim dáº»o ngá»t Ä‘áº­m Ä‘Ã .",
            BasePrice = 52000,
            ImageUrl = "/images/products/matcha-latte-tran-chau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha latte kem cheese",
            Slug = "matcha-latte-kem-cheese",
            ProductType = "DRINK",
            Description = "Vá»‹ chÃ¡t nháº¹ cá»§a matcha hÃ²a quyá»‡n cÃ¹ng lá»›p kem phÃ´ mai bÃ©o ngáº­y máº·n mÃ²i.",
            BasePrice = 55000,
            ImageUrl = "/images/products/matcha-latte-kem-cheese.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha latte Ä‘áº­u Ä‘á»",
            Slug = "matcha-latte-dau-do",
            ProductType = "DRINK",
            Description = "Sá»± káº¿t há»£p chuáº©n vá»‹ Nháº­t: Matcha thanh mÃ¡t vÃ  háº¡t Ä‘áº­u Ä‘á» bÃ¹i ngá»t dáº»o thÆ¡m.",
            BasePrice = 55000,
            ImageUrl = "/images/products/matcha-latte-dau-do.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha dÃ¢u",
            Slug = "matcha-dau",
            ProductType = "DRINK",
            Description = "Hai táº§ng mÃ u xanh - Ä‘á» báº¯t máº¯t, vá»‹ dÃ¢u tÃ¢y ngá»t ngÃ o cÃ¢n báº±ng vá»‹ chÃ¡t matcha.",
            BasePrice = 52000,
            ImageUrl = "/images/products/matcha-dau.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha dá»«a",
            Slug = "matcha-dua",
            ProductType = "DRINK",
            Description = "Matcha Nháº­t Báº£n thÆ¡m dá»‹u káº¿t há»£p nÆ°á»›c cá»‘t dá»«a Báº¿n Tre bÃ©o bÃ¹i thanh mÃ¡t.",
            BasePrice = 52000,
            ImageUrl = "/images/products/matcha-dua.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Matcha Ä‘Ã¡ xay",
            Slug = "matcha-da-xay-cacao",
            ProductType = "DRINK",
            Description = "Matcha xay nhuyá»…n cÃ¹ng Ä‘Ã¡ tuyáº¿t vÃ  sá»¯a, phá»§ ngá»n kem tÆ°Æ¡i whipping cream má»‹n mÃ ng.",
            BasePrice = 55000,
            ImageUrl = "/images/products/matcha-da-xay.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Cacao sá»¯a Ä‘Ã¡",
            Slug = "cacao-sua-da",
            ProductType = "DRINK",
            Description = "Cacao nguyÃªn cháº¥t Ä‘áº­m Ä‘Ã  sÃ¡nh quyá»‡n cÃ¹ng sá»¯a Ä‘áº·c vÃ  Ä‘Ã¡ mÃ¡t láº¡nh.",
            BasePrice = 45000,
            ImageUrl = "/images/products/cacao-sua-da.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Cacao nÃ³ng",
            Slug = "cacao-nong",
            ProductType = "DRINK",
            Description = "TÃ¡ch cacao nÃ³ng áº¥m lÃ²ng, thÆ¡m lá»«ng hÆ°Æ¡ng socola xua tan ngÃ y láº¡nh.",
            BasePrice = 42000,
            ImageUrl = "/images/products/cacao-nong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Cacao kem cheese",
            Slug = "cacao-kem-cheese",
            ProductType = "DRINK",
            Description = "Cacao Ä‘áº­m Ä‘Ã  sÃ¡nh má»‹n phá»§ lá»›p kem bÃ©o máº·n cheese foam khÃ³ cÆ°á»¡ng.",
            BasePrice = 52000,
            ImageUrl = "/images/products/cacao-kem-cheese.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Cacao Ä‘Ã¡ xay",
            Slug = "cacao-da-xay-matcha",
            ProductType = "DRINK",
            Description = "Cacao xay Ä‘Ã¡ tuyáº¿t mÃ¡t láº¡nh sáº£ng khoÃ¡i phá»§ sá»‘t socola vÃ  kem whipping.",
            BasePrice = 55000,
            ImageUrl = "/images/products/cacao-da-xay.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Socola sá»¯a Ä‘Ã¡",
            Slug = "socola-sua-da",
            ProductType = "DRINK",
            Description = "Socola sá»¯a ngá»t ngÃ o Ãªm dá»‹u, mÃ³n khoÃ¡i kháº©u cá»§a tÃ­n Ä‘á»“ Ä‘á»“ ngá»t.",
            BasePrice = 45000,
            ImageUrl = "/images/products/socola-sua-da.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catMatchaCacao.Id,
            Name = "Socola báº¡c hÃ ",
            Slug = "socola-bac-ha",
            ProductType = "DRINK",
            Description = "Vá»‹ ngá»t Ä‘áº¯ng cá»§a socola hÃ²a cÃ¹ng vá»‹ the mÃ¡t sáº£ng khoÃ¡i cá»§a siro báº¡c hÃ .",
            BasePrice = 48000,
            ImageUrl = "/images/products/socola-bac-ha.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.7 Frappe & Äá»“ Uá»‘ng ÄÃ¡ Xay ---
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Matcha Ä‘Ã¡ xay Frappe",
            Slug = "matcha-da-xay-frappe",
            ProductType = "DRINK",
            Description = "Matcha Uji Nháº­t xay nhuyá»…n má»‹n cÃ¹ng sá»¯a vÃ  Ä‘Ã¡ tuyáº¿t, phá»§ kem whipping bÃ©o ngáº­y.",
            BasePrice = 55000,
            ImageUrl = "/images/products/matcha-da-xay-frappe.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Socola Ä‘Ã¡ xay Frappe",
            Slug = "socola-da-xay-frappe",
            ProductType = "DRINK",
            Description = "Socola Ä‘en thÆ°á»£ng háº¡ng xay cÃ¹ng Ä‘Ã¡ tuyáº¿t mÃ¡t láº¡nh ngáº­p trÃ n nÄƒng lÆ°á»£ng.",
            BasePrice = 55000,
            ImageUrl = "/images/products/socola-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Cacao Ä‘Ã¡ xay Frappe",
            Slug = "cacao-da-xay-frappe",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng cacao ná»“ng nÃ n xay má»‹n sÃ¡nh nhÆ° kem tuyáº¿t mÃ¹a hÃ¨.",
            BasePrice = 55000,
            ImageUrl = "/images/products/cacao-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Cookies and cream Ä‘Ã¡ xay",
            Slug = "cookies-and-cream-da-xay",
            ProductType = "DRINK",
            Description = "BÃ¡nh quy cookies giÃ²n rá»¥m xay cÃ¹ng sá»¯a vani vÃ  phá»§ vá»¥n bÃ¡nh giÃ²n tan.",
            BasePrice = 58000,
            ImageUrl = "/images/products/cookies-and-cream-da-xay.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Oreo Ä‘Ã¡ xay Frappe",
            Slug = "oreo-da-xay-frappe",
            ProductType = "DRINK",
            Description = "BÃ¡nh Oreo Ä‘en káº¹p kem xay nhuyá»…n cÃ¹ng kem bÃ©o vÃ  sá»‘t socola Ä‘áº­m Ä‘áº·c.",
            BasePrice = 58000,
            ImageUrl = "/images/products/oreo-da-xay-frappe.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "DÃ¢u Ä‘Ã¡ xay Frappe",
            Slug = "dau-da-xay-frappe",
            ProductType = "DRINK",
            Description = "DÃ¢u tÃ¢y tÆ°Æ¡i chua ngá»t xay tuyáº¿t mÃ¡t láº¡nh, mÃ u há»“ng pháº¥n Ä‘Ã¡ng yÃªu.",
            BasePrice = 55000,
            ImageUrl = "/images/products/dau-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "XoÃ i Ä‘Ã¡ xay Frappe",
            Slug = "xoai-da-xay-frappe",
            ProductType = "DRINK",
            Description = "XoÃ i cÃ¡t chÃ­n vÃ ng Æ°Æ¡m xay mÃ¡t láº¡nh cÃ¹ng sá»¯a chua vÃ  Ä‘Ã¡ tuyáº¿t sáº£ng khoÃ¡i.",
            BasePrice = 55000,
            ImageUrl = "/images/products/xoai-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Viá»‡t quáº¥t Ä‘Ã¡ xay Frappe",
            Slug = "viet-quat-da-xay-frappe",
            ProductType = "DRINK",
            Description = "Viá»‡t quáº¥t Báº¯c Má»¹ má»ng nÆ°á»›c xay Ä‘Ã¡ tuyáº¿t giÃ u cháº¥t chá»‘ng lÃ£o hÃ³a.",
            BasePrice = 58000,
            ImageUrl = "/images/products/viet-quat-da-xay-frappe.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Caramel Ä‘Ã¡ xay Frappe",
            Slug = "caramel-da-xay-frappe",
            ProductType = "DRINK",
            Description = "Sá»‘t caramel náº¥u thÆ¡m bÆ¡ xay cÃ¹ng Ä‘Ã¡ sá»¯a ngá»t ngÃ o Ãªm Ã¡i.",
            BasePrice = 55000,
            ImageUrl = "/images/products/caramel-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "CÃ  phÃª Ä‘Ã¡ xay Frappe",
            Slug = "ca-phe-da-xay-frappe",
            ProductType = "DRINK",
            Description = "CÃ  phÃª Robusta Äáº¯k Láº¯k Ä‘áº­m Ä‘Ã  xay Ä‘Ã¡ tuyáº¿t sáº£ng khoÃ¡i tá»‰nh tÃ¡o cáº£ ngÃ y.",
            BasePrice = 52000,
            ImageUrl = "/images/products/ca-phe-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Mocha Ä‘Ã¡ xay Frappe",
            Slug = "mocha-da-xay-frappe",
            ProductType = "DRINK",
            Description = "Báº£n hÃ²a táº¥u giá»¯a cÃ  phÃª espresso vÃ  socola Ä‘en xay má»‹n phá»§ kem bÃ´ng tuyáº¿t.",
            BasePrice = 55000,
            ImageUrl = "/images/products/mocha-da-xay-frappe.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Frappuccino caramel",
            Slug = "frappuccino-caramel",
            ProductType = "DRINK",
            Description = "CÃ  phÃª frappuccino phong cÃ¡ch Ã Ä‘Æ°á»£m vá»‹ caramel bÃ©o ngáº­y vÃ  sá»‘t kem vani.",
            BasePrice = 60000,
            ImageUrl = "/images/products/frappuccino-caramel.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFrappeIceBlended.Id,
            Name = "Frappuccino socola",
            Slug = "frappuccino-socola",
            ProductType = "DRINK",
            Description = "Frappuccino socola thÆ°á»£ng háº¡ng rÆ°á»›i sá»‘t fudge socola Ä‘áº­m Ä‘Ã .",
            BasePrice = 60000,
            ImageUrl = "/images/products/frappuccino-socola.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.8 NÆ°á»›c Ã‰p TrÃ¡i CÃ¢y ---
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p cam",
            Slug = "nuoc-ep-cam",
            ProductType = "DRINK",
            Description = "Cam sÃ nh tÆ°Æ¡i váº¯t nguyÃªn cháº¥t má»ng nÆ°á»›c dá»“i dÃ o vitamin C tÄƒng Ä‘á» khÃ¡ng.",
            BasePrice = 40000,
            ImageUrl = "/images/products/nuoc-ep-cam.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p dÆ°a háº¥u",
            Slug = "nuoc-ep-dua-hau",
            ProductType = "DRINK",
            Description = "DÆ°a háº¥u Ä‘á» ngá»t mÃ¡t tá»± nhiÃªn giáº£i nhiá»‡t tá»©c thÃ¬ trong ngÃ y oi bá»©c.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-ep-dua-hau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p dá»©a",
            Slug = "nuoc-ep-dua",
            ProductType = "DRINK",
            Description = "Dá»©a chÃ­n thÆ¡m vÃ ng Æ°Æ¡m chua ngá»t tá»± nhiÃªn há»— trá»£ tiÃªu hÃ³a vÃ  giá»¯ dÃ¡ng.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-ep-dua.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p tÃ¡o",
            Slug = "nuoc-ep-tao",
            ProductType = "DRINK",
            Description = "TÃ¡o New Zealand Ã©p nguyÃªn cháº¥t ngá»t thanh giÃ²n mÃ¡t tá»‘t cho tim máº¡ch.",
            BasePrice = 42000,
            ImageUrl = "/images/products/nuoc-ep-tao.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p cÃ  rá»‘t",
            Slug = "nuoc-ep-ca-rot",
            ProductType = "DRINK",
            Description = "CÃ  rá»‘t tÆ°Æ¡i giÃ u beta-carotene sÃ¡ng máº¯t vÃ  Ä‘áº¹p da má»‹n mÃ ng.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-ep-ca-rot.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p á»•i",
            Slug = "nuoc-ep-oi",
            ProductType = "DRINK",
            Description = "á»”i ruá»™t há»“ng tÆ°Æ¡i ngon giÃ u vitamin C gáº¥p 4 láº§n cam tÆ°Æ¡i.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-ep-oi.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p dÃ¢u",
            Slug = "nuoc-ep-dau",
            ProductType = "DRINK",
            Description = "DÃ¢u tÃ¢y ÄÃ  Láº¡t Ã©p nguyÃªn quáº£ mÃ u Ä‘á» tháº¯m quyáº¿n rÅ© vá»‹ chua ngá»t tao nhÃ£.",
            BasePrice = 48000,
            ImageUrl = "/images/products/nuoc-ep-dau.jpeg",
            IsBestSeller = false,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p xoÃ i",
            Slug = "nuoc-ep-xoai",
            ProductType = "DRINK",
            Description = "XoÃ i cÃ¡t HÃ²a Lá»™c Ã©p má»‹n ngá»t Ä‘áº­m Ä‘Ã  hÆ°Æ¡ng vá»‹ trÃ¡i cÃ¢y nhiá»‡t Ä‘á»›i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/nuoc-ep-xoai.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p chanh dÃ¢y",
            Slug = "nuoc-ep-chanh-day",
            ProductType = "DRINK",
            Description = "Chanh dÃ¢y tÆ°Æ¡i lá»c háº¡t chua ngá»t thanh tao kÃ­ch thÃ­ch vá»‹ giÃ¡c.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-ep-chanh-day.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p cÃ³c",
            Slug = "nuoc-ep-coc",
            ProductType = "DRINK",
            Description = "CÃ³c non chua giÃ²n rá»¥m Ã©p nguyÃªn cháº¥t Ä‘iá»ƒm xuyáº¿t xÃ­u muá»‘i á»›t nháº¹.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-ep-coc.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p thÆ¡m cÃ  rá»‘t",
            Slug = "nuoc-ep-thom-ca-rot",
            ProductType = "DRINK",
            Description = "Sá»± káº¿t há»£p hoÃ n háº£o giá»¯a vá»‹ ngá»t thanh cÃ  rá»‘t vÃ  chua nháº¹ cá»§a thÆ¡m.",
            BasePrice = 42000,
            ImageUrl = "/images/products/nuoc-ep-thom-ca-rot.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p cam cÃ  rá»‘t",
            Slug = "nuoc-ep-cam-ca-rot",
            ProductType = "DRINK",
            Description = "Bá»™ Ä‘Ã´i cam vÃ ng vÃ  cÃ  rá»‘t giÃ u vitamin bá»• sung nÄƒng lÆ°á»£ng tÆ°Æ¡i má»›i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/nuoc-ep-cam-ca-rot.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p tÃ¡o dá»©a",
            Slug = "nuoc-ep-tao-dua",
            ProductType = "DRINK",
            Description = "TÃ¡o ngá»t dá»‹u quyá»‡n dá»©a thÆ¡m chua thanh táº¡o hÆ°Æ¡ng vá»‹ thanh lá»c tuyá»‡t vá»i.",
            BasePrice = 45000,
            ImageUrl = "/images/products/nuoc-ep-tao-dua.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p dÆ°a háº¥u dá»©a",
            Slug = "nuoc-ep-dua-hau-dua",
            ProductType = "DRINK",
            Description = "DÆ°a háº¥u ngá»t nÆ°á»›c phá»‘i dá»©a nhiá»‡t Ä‘á»›i giáº£i nhiá»‡t sáº£ng khoÃ¡i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/nuoc-ep-dua-hau-dua.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catFruitJuice.Id,
            Name = "NÆ°á»›c Ã©p trÃ¡i cÃ¢y há»—n há»£p",
            Slug = "nuoc-ep-trai-cay-hon-hop",
            ProductType = "DRINK",
            Description = "CÃ´ng thá»©c detox tá»•ng há»£p cam, tÃ¡o, cÃ  rá»‘t vÃ  dá»©a tÆ°Æ¡i thanh lá»c cÆ¡ thá»ƒ.",
            BasePrice = 48000,
            ImageUrl = "/images/products/nuoc-ep-trai-cay-hon-hop.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.9 Soda & Äá»“ Uá»‘ng CÃ³ Gas ---
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda chanh",
            Slug = "soda-chanh",
            ProductType = "DRINK",
            Description = "Soda chanh tÆ°Æ¡i sá»§i bá»t mÃ¡t láº¡nh cá»• Ä‘iá»ƒn giáº£i nhiá»‡t cá»±c nhanh.",
            BasePrice = 35000,
            ImageUrl = "/images/products/soda-chanh.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda viá»‡t quáº¥t",
            Slug = "soda-viet-quat",
            ProductType = "DRINK",
            Description = "MÃ u tÃ­m biáº¿c huyá»n áº£o, vá»‹ viá»‡t quáº¥t ngá»t thÆ¡m hÃ²a cÃ¹ng bá»t ga sáº£ng khoÃ¡i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/soda-viet-quat.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda dÃ¢u",
            Slug = "soda-dau",
            ProductType = "DRINK",
            Description = "Soda dÃ¢u tÃ¢y Ä‘á» tÆ°Æ¡i chua ngá»t dá»‹u dÃ ng Ä‘iá»ƒm xuyáº¿t lÃ¡ báº¡c hÃ .",
            BasePrice = 40000,
            ImageUrl = "/images/products/soda-dau.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda Ä‘Ã o",
            Slug = "soda-dao",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng Ä‘Ã o thÆ¡m ná»©c quyá»‡n cÃ¹ng bá»t ga sá»§i tÄƒm kÃ­ch thÃ­ch vá»‹ giÃ¡c.",
            BasePrice = 40000,
            ImageUrl = "/images/products/soda-dao.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda kiwi",
            Slug = "soda-kiwi",
            ProductType = "DRINK",
            Description = "MÃ u xanh ngá»c bÃ­ch tá»« kiwi tÆ°Æ¡i chua thanh mÃ¡t rÆ°á»£i.",
            BasePrice = 42000,
            ImageUrl = "/images/products/soda-kiwi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda chanh dÃ¢y",
            Slug = "soda-chanh-day",
            ProductType = "DRINK",
            Description = "Chanh dÃ¢y tÆ°Æ¡i chua ngá»t hÃ²a cÃ¹ng soda bá»t ga bá»«ng tá»‰nh tá»©c thÃ¬.",
            BasePrice = 38000,
            ImageUrl = "/images/products/soda-chanh-day.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda báº¡c hÃ ",
            Slug = "soda-bac-ha",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng báº¡c hÃ  xanh mÃ¡t the the láº¡nh buá»‘t cuá»‘n hÃºt má»i Ã¡nh nhÃ¬n.",
            BasePrice = 38000,
            ImageUrl = "/images/products/soda-bac-ha.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda cam",
            Slug = "soda-cam",
            ProductType = "DRINK",
            Description = "Cam vÃ ng sá»§i bá»t trÃ n Ä‘áº§y sá»©c sá»‘ng vÃ  vitamin C.",
            BasePrice = 38000,
            ImageUrl = "/images/products/soda-cam.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda tÃ¡o xanh",
            Slug = "soda-tao-xanh",
            ProductType = "DRINK",
            Description = "TÃ¡o xanh giÃ²n ngá»t káº¿t há»£p soda ga tÆ°Æ¡i mÃ¡t tráº» trung.",
            BasePrice = 40000,
            ImageUrl = "/images/products/soda-tao-xanh.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda nhiá»‡t Ä‘á»›i",
            Slug = "soda-nhiet-doi",
            ProductType = "DRINK",
            Description = "Há»—n há»£p trÃ¡i cÃ¢y nhiá»‡t Ä‘á»›i thÆ¡m mÃ¡t bÃ¹ng ná»• cÃ¹ng bá»t ga láº¥p lÃ¡nh.",
            BasePrice = 45000,
            ImageUrl = "/images/products/soda-nhiet-doi.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda xoÃ i",
            Slug = "soda-xoai",
            ProductType = "DRINK",
            Description = "XoÃ i chÃ­n vÃ ng ngá»t ngÃ o káº¿t há»£p bá»t ga mÃ¡t láº¡nh sáº£ng khoÃ¡i.",
            BasePrice = 40000,
            ImageUrl = "/images/products/soda-xoai.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda váº£i",
            Slug = "soda-vai",
            ProductType = "DRINK",
            Description = "HÆ°Æ¡ng váº£i ngá»t dá»‹u quÃ½ phÃ¡i trong tá»«ng ngá»¥m soda sá»§i tÄƒm.",
            BasePrice = 42000,
            ImageUrl = "/images/products/soda-vai.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda dÆ°a lÆ°á»›i",
            Slug = "soda-dua-luoi",
            ProductType = "DRINK",
            Description = "DÆ°a lÆ°á»›i thanh tao ngá»t mÃ¡t sáº£ng khoÃ¡i ngÃ y hÃ¨.",
            BasePrice = 42000,
            ImageUrl = "/images/products/soda-dua-luoi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catSodaGas.Id,
            Name = "Soda blue ocean",
            Slug = "soda-blue-ocean",
            ProductType = "DRINK",
            Description = "Sáº¯c xanh Ä‘áº¡i dÆ°Æ¡ng sÃ¢u tháº³m tá»« siro Blue Curacao cam Ä‘áº¯ng vÃ  soda sáº£ng khoÃ¡i.",
            BasePrice = 45000,
            ImageUrl = "/images/products/soda-blue-ocean.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.10 NÆ°á»›c Chanh & Äá»“ Uá»‘ng Giáº£i KhÃ¡t ---
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Chanh tÆ°Æ¡i",
            Slug = "chanh-tuoi-da-duong",
            ProductType = "DRINK",
            Description = "NÆ°á»›c chanh tÆ°Æ¡i Ä‘Ã¡ Ä‘Æ°á»ng truyá»n thá»‘ng thanh mÃ¡t bÃ¬nh dá»‹.",
            BasePrice = 28000,
            ImageUrl = "/images/products/chanh-tuoi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Chanh máº­t ong",
            Slug = "chanh-mat-ong-giai-khat",
            ProductType = "DRINK",
            Description = "Chanh tÆ°Æ¡i káº¿t há»£p máº­t ong rá»«ng nguyÃªn cháº¥t ngá»t thanh áº¥m Ã¡p.",
            BasePrice = 35000,
            ImageUrl = "/images/products/chanh-mat-ong.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Chanh dÃ¢y",
            Slug = "chanh-day-da-duong",
            ProductType = "DRINK",
            Description = "NÆ°á»›c cá»‘t chanh dÃ¢y thÆ¡m lá»«ng háº¡t giÃ²n ngá»t ngÃ o giáº£i khÃ¡t.",
            BasePrice = 32000,
            ImageUrl = "/images/products/chanh-day.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Táº¯c máº­t ong",
            Slug = "tac-mat-ong-giai-khat",
            ProductType = "DRINK",
            Description = "Táº¯c thÆ¡m mÃ¹i tinh dáº§u quáº¥t hÃ²a cÃ¹ng máº­t ong hoa cÃ  phÃª thanh ngá»t.",
            BasePrice = 32000,
            ImageUrl = "/images/products/tac-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Táº¯c xÃ­ muá»™i",
            Slug = "tac-xi-muoi",
            ProductType = "DRINK",
            Description = "Vá»‹ máº·n ngá»t chua cay hÃ i hÃ²a cá»§a xÃ­ muá»™i Báº¯c ngÃ¢m táº¯c giáº£i cáº£m thanh giá»ng.",
            BasePrice = 35000,
            ImageUrl = "/images/products/tac-xi-muoi.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Chanh muá»‘i",
            Slug = "chanh-muoi-lau-nam",
            ProductType = "DRINK",
            Description = "Chanh muá»‘i lÃ¢u nÄƒm ngÃ¢m máº­t Ä‘Æ°á»ng, bÃ¹ Ä‘iá»‡n giáº£i cá»±c tá»‘t sau khi váº­n Ä‘á»™ng.",
            BasePrice = 32000,
            ImageUrl = "/images/products/chanh-muoi.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "Chanh sáº£",
            Slug = "chanh-sa-giai-nhiet",
            ProductType = "DRINK",
            Description = "Chanh tÆ°Æ¡i thÆ¡m lá»«ng hÆ°Æ¡ng sáº£ Ä‘áº­p dáº­p the mÃ¡t thanh lá»c cÆ¡ thá»ƒ.",
            BasePrice = 35000,
            ImageUrl = "/images/products/chanh-sa.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "NÆ°á»›c mÆ¡",
            Slug = "nuoc-mo-chua-huong",
            ProductType = "DRINK",
            Description = "MÆ¡ ngÃ¢m chÃ¹a HÆ°Æ¡ng chua ngá»t Ä‘áº­m Ä‘Ã  phong vá»‹ HÃ  thÃ nh xÆ°a.",
            BasePrice = 32000,
            ImageUrl = "/images/products/nuoc-mo.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "NÆ°á»›c sáº¥u",
            Slug = "nuoc-sau-ngam-gung",
            ProductType = "DRINK",
            Description = "Quáº£ sáº¥u giÃ²n sáº§n sáº­t ngÃ¢m gá»«ng á»›t chua cay ngá»t dá»‹u mÃ¡t ruá»™t.",
            BasePrice = 32000,
            ImageUrl = "/images/products/nuoc-sau.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "NÆ°á»›c nha Ä‘am",
            Slug = "nuoc-nha-dam-duong-phen",
            ProductType = "DRINK",
            Description = "Tháº¡ch nha Ä‘am tÆ°Æ¡i giÃ²n mÃ¡t thanh nhiá»‡t lÃ m mÃ¡t cÆ¡ thá»ƒ tá»©c thÃ¬.",
            BasePrice = 35000,
            ImageUrl = "/images/products/nuoc-nha-dam.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "NÆ°á»›c dá»«a tÆ°Æ¡i",
            Slug = "nuoc-dua-tuoi-ben-tre",
            ProductType = "DRINK",
            Description = "Dá»«a xiÃªm Báº¿n Tre ngá»t nÆ°á»›c thanh khiáº¿t nguyÃªn quáº£ tá»± nhiÃªn.",
            BasePrice = 38000,
            ImageUrl = "/images/products/nuoc-dua-tuoi.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "NÆ°á»›c dá»«a táº¯c",
            Slug = "nuoc-dua-tac-sai-gon",
            ProductType = "DRINK",
            Description = "NÆ°á»›c dá»«a xiÃªm ngá»t mÃ¡t thÃªm chÃºt nÆ°á»›c cá»‘t táº¯c thÆ¡m dá»‹u vÃ  cÃ¹i dá»«a non giÃ²n.",
            BasePrice = 40000,
            ImageUrl = "/images/products/nuoc-dua-tac.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catLemonRefreshment.Id,
            Name = "NÆ°á»›c Ã©p chanh dÃ¢y máº­t ong",
            Slug = "nuoc-ep-chanh-day-mat-ong",
            ProductType = "DRINK",
            Description = "Sá»± hÃ²a quyá»‡n sÃ¡nh má»‹n giá»¯a chanh dÃ¢y vÃ  máº­t ong hoa rá»«ng nguyÃªn cháº¥t.",
            BasePrice = 40000,
            ImageUrl = "/images/products/nuoc-ep-chanh-day-mat-ong.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        // --- 5.1.11 CÃ  PhÃª & Äá»“ Uá»‘ng Bá»• Sung ---
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "CÃ  phÃª Ä‘en",
            Slug = "ca-phe-den-da",
            ProductType = "DRINK",
            Description = "CÃ  phÃª phin truyá»n thá»‘ng Ä‘áº­m Ä‘Ã  vá»‹ Ä‘áº¯ng nguyÃªn báº£n vÃ  háº­u vá»‹ ngá»t sÃ¢u.",
            BasePrice = 28000,
            ImageUrl = "/images/products/ca-phe-den.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "CÃ  phÃª sá»¯a",
            Slug = "ca-phe-sua-da-sai-gon",
            ProductType = "DRINK",
            Description = "CÃ  phÃª sá»¯a Ä‘Ã¡ SÃ i GÃ²n thÆ¡m ná»“ng, Ä‘áº­m Ä‘Ã  vá»‹ ngá»t bÃ©o cá»§a sá»¯a Ä‘áº·c hÃ²a cÃ¹ng cÃ  phÃª Ä‘áº­m.",
            BasePrice = 32000,
            ImageUrl = "/images/products/ca-phe-sua.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Báº¡c xá»‰u",
            Slug = "bac-xiu-da-ngot-ngao",
            ProductType = "DRINK",
            Description = "Nhiá»u sá»¯a Ã­t cÃ  phÃª, bÃ©o ngáº­y ngá»t ngÃ o thÃ­ch há»£p cho ngÆ°á»i thÃ­ch cÃ  phÃª nháº¹ nhÃ ng.",
            BasePrice = 35000,
            ImageUrl = "/images/products/bac-xiu.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "CÃ  phÃª muá»‘i",
            Slug = "ca-phe-muoi-hue",
            ProductType = "DRINK",
            Description = "CÃ  phÃª Ä‘áº­m vá»‹ nÃ¢ng Ä‘á»¡ lá»›p kem muá»‘i bÃ©o ngáº­y máº·n mÃ  phong cÃ¡ch xá»© Huáº¿.",
            BasePrice = 38000,
            ImageUrl = "/images/products/ca-phe-muoi.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Latte",
            Slug = "latte-art-y",
            ProductType = "DRINK",
            Description = "CÃ  phÃª espresso Ã hÃ²a cÃ¹ng sá»¯a nÃ³ng Ä‘Ã¡nh bá»t má»‹n mÃ ng nghá»‡ thuáº­t latte art.",
            BasePrice = 45000,
            ImageUrl = "/images/products/latte.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Cappuccino",
            Slug = "cappuccino-y",
            ProductType = "DRINK",
            Description = "Lá»›p bá»t sá»¯a dÃ y xá»‘p phá»§ bá»™t quáº¿ cacao thÆ¡m ná»“ng trÃªn ná»n cÃ  phÃª espresso.",
            BasePrice = 45000,
            ImageUrl = "/images/products/cappuccino.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Americano",
            Slug = "americano-da",
            ProductType = "DRINK",
            Description = "Espresso pha loÃ£ng vá»›i nÆ°á»›c thanh khiáº¿t, thÆ¡m ná»“ng dá»‹u Ãªm khÃ´ng gáº¯t.",
            BasePrice = 35000,
            ImageUrl = "/images/products/americano.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Mocha",
            Slug = "mocha-socola-nong-da",
            ProductType = "DRINK",
            Description = "Sá»± káº¿t há»£p ngá»t ngÃ o giá»¯a espresso, socola Ä‘en vÃ  sá»¯a nÃ³ng sÃ¡nh má»‹n.",
            BasePrice = 48000,
            ImageUrl = "/images/products/mocha.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Caramel macchiato",
            Slug = "caramel-macchiato-coffee",
            ProductType = "DRINK",
            Description = "Sá»¯a tÆ°Æ¡i Ä‘Ã¡nh bá»t, cÃ  phÃª espresso vÃ  nhá»¯ng vá»‡t sá»‘t caramel Ã³ng áº£ ngá»t ngÃ o.",
            BasePrice = 48000,
            ImageUrl = "/images/products/caramel-macchiato.jpeg",
            IsBestSeller = true,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "Espresso",
            Slug = "espresso-shot",
            ProductType = "DRINK",
            Description = "Má»™t shot cÃ  phÃª Ä‘áº­m Ä‘áº·c chiáº¿t xuáº¥t Ã¡p suáº¥t cao vá»›i lá»›p crema vÃ ng dÃ y má»‹n.",
            BasePrice = 30000,
            ImageUrl = "/images/products/espresso.jpeg",
            IsBestSeller = false,
            IsNew = false,
            IsActive = true,
            StockStatus = 1
        });
        products.Add(new Product
        {
            CategoryId = catCoffee.Id,
            Name = "CÃ  phÃª cá»‘t dá»«a",
            Slug = "ca-phe-cot-dua-da-xay",
            ProductType = "DRINK",
            Description = "CÃ  phÃª Ä‘áº­m Ä‘Ã  hÃ²a cÃ¹ng nÆ°á»›c cá»‘t dá»«a xay Ä‘Ã¡ tuyáº¿t bÃ©o bÃ¹i thÆ¡m lá»«ng.",
            BasePrice = 45000,
            ImageUrl = "/images/products/ca-phe-cot-dua.jpeg",
            IsBestSeller = true,
            IsNew = true,
            IsActive = true,
            StockStatus = 1
        });

        context.Products.AddRange(products);
        await context.SaveChangesAsync();

        // ==========================================
        // 6. RECIPES FOR PRODUCTS (BOM / COSTING)
        // ==========================================
        var r1M = new Recipe { ProductId = p1.Id, Size = "M", Notes = "CÃ´ng thá»©c chuáº©n Size M" };
        var r1L = new Recipe { ProductId = p1.Id, Size = "L", Notes = "CÃ´ng thá»©c chuáº©n Size L" };
        context.Recipes.AddRange(r1M, r1L);
        await context.SaveChangesAsync();

        context.RecipeIngredients.AddRange(
            new RecipeIngredient { RecipeId = r1M.Id, IngredientId = ingBlackTea.Id, Amount = 150 },
            new RecipeIngredient { RecipeId = r1M.Id, IngredientId = ingFreshMilk.Id, Amount = 80 },
            new RecipeIngredient { RecipeId = r1M.Id, IngredientId = ingSugarSyrup.Id, Amount = 25 },
            new RecipeIngredient { RecipeId = r1L.Id, IngredientId = ingBlackTea.Id, Amount = 200 },
            new RecipeIngredient { RecipeId = r1L.Id, IngredientId = ingFreshMilk.Id, Amount = 110 },
            new RecipeIngredient { RecipeId = r1L.Id, IngredientId = ingSugarSyrup.Id, Amount = 35 }
        );
        await context.SaveChangesAsync();

        // ==========================================
        // 7. STOCK BATCHES (FEFO: First Expired First Out)
        // ==========================================
        context.StockBatches.AddRange(
            new StockBatch
            {
                IngredientId = ingBlackTea.Id,
                BatchNumber = "LOT-TEA-20261001",
                ManufactureDate = DateTime.UtcNow.AddDays(-15),
                ExpiryDate = DateTime.UtcNow.AddMonths(12),
                InitialQuantity = 30000,
                CurrentQuantity = 25000,
                UnitCost = 30
            },
            new StockBatch
            {
                IngredientId = ingFreshMilk.Id,
                BatchNumber = "LOT-MILK-20261014",
                ManufactureDate = DateTime.UtcNow.AddDays(-2),
                ExpiryDate = DateTime.UtcNow.AddDays(12), // FEFO short shelf life
                InitialQuantity = 40000,
                CurrentQuantity = 30000,
                UnitCost = 28
            },
            new StockBatch
            {
                IngredientId = ingOolongTea.Id,
                BatchNumber = "LOT-FBALL-20261010",
                ManufactureDate = DateTime.UtcNow.AddDays(-6),
                ExpiryDate = DateTime.UtcNow.AddMonths(3),
                InitialQuantity = 1500,
                CurrentQuantity = 1200,
                UnitCost = 800
            },
            new StockBatch
            {
                IngredientId = ingPearl.Id,
                BatchNumber = "LOT-CHICK-20261012",
                ManufactureDate = DateTime.UtcNow.AddDays(-4),
                ExpiryDate = DateTime.UtcNow.AddMonths(2),
                InitialQuantity = 25000,
                CurrentQuantity = 20000,
                UnitCost = 110
            },
            new StockBatch
            {
                IngredientId = ingCheeseFoam.Id,
                BatchNumber = "LOT-POT-20261005",
                ManufactureDate = DateTime.UtcNow.AddDays(-11),
                ExpiryDate = DateTime.UtcNow.AddMonths(6),
                InitialQuantity = 30000,
                CurrentQuantity = 25000,
                UnitCost = 65
            }
        );
        await context.SaveChangesAsync();

        // ==========================================
        // 8. PURCHASE RECEIPTS (NHáº¬P KHO) & AUDIT
        // ==========================================
        var receipt1 = new PurchaseReceipt
        {
            ReceiptCode = "PNK" + DateTime.UtcNow.ToString("yyyyMMdd") + "-01",
            SupplierName = "CÃ´ng ty TNHH Thá»±c Pháº©m TÆ°Æ¡i Sáº¡ch HoÃ ng Gia",
            CreatedByUserId = warehouse.Id,
            TotalCost = 4500000,
            Status = "Completed",
            Notes = "Nháº­p nguyÃªn liá»‡u tÆ°Æ¡i cho thá»±c Ä‘Æ¡n Ä‘á»“ Äƒn vÃ  trÃ  sá»¯a tuáº§n má»›i",
            CreatedAt = DateTime.UtcNow.AddDays(-3)
        };
        context.PurchaseReceipts.Add(receipt1);
        await context.SaveChangesAsync();

        context.PurchaseReceiptItems.AddRange(
            new PurchaseReceiptItem
            {
                PurchaseReceiptId = receipt1.Id,
                IngredientId = ingOolongTea.Id,
                Quantity = 1000,
                UnitPrice = 800,
                BatchNumber = "LOT-FBALL-20261010",
                ExpiryDate = DateTime.UtcNow.AddMonths(3)
            },
            new PurchaseReceiptItem
            {
                PurchaseReceiptId = receipt1.Id,
                IngredientId = ingPearl.Id,
                Quantity = 20000,
                UnitPrice = 110,
                BatchNumber = "LOT-CHICK-20261012",
                ExpiryDate = DateTime.UtcNow.AddMonths(2)
            },
            new PurchaseReceiptItem
            {
                PurchaseReceiptId = receipt1.Id,
                IngredientId = ingCheeseFoam.Id,
                Quantity = 20000,
                UnitPrice = 65,
                BatchNumber = "LOT-POT-20261005",
                ExpiryDate = DateTime.UtcNow.AddMonths(6)
            }
        );

        var audit1 = new StockAudit
        {
            AuditCode = "KK" + DateTime.UtcNow.ToString("yyyyMMdd") + "-01",
            AuditedByUserId = warehouse.Id,
            AuditDate = DateTime.UtcNow.AddDays(-1),
            Status = "Completed",
            Notes = "Kiá»ƒm kÃª Ä‘á»‹nh ká»³ Ä‘áº§u tuáº§n - chÃªnh lá»‡ch trong má»©c hao há»¥t cháº¿ biáº¿n cho phÃ©p"
        };
        context.StockAudits.Add(audit1);
        await context.SaveChangesAsync();

        context.StockAuditItems.AddRange(
            new StockAuditItem
            {
                StockAuditId = audit1.Id,
                IngredientId = ingFreshMilk.Id,
                SystemQuantity = 30200,
                ActualQuantity = 30000,
                Variance = -200,
                Reason = "Hao há»¥t tá»± nhiÃªn khi Ä‘ong rÃ³t pha cháº¿"
            },
            new StockAuditItem
            {
                StockAuditId = audit1.Id,
                IngredientId = ingOolongTea.Id,
                SystemQuantity = 1200,
                ActualQuantity = 1200,
                Variance = 0,
                Reason = "Sá»‘ lÆ°á»£ng khá»›p hoÃ n toÃ n"
            }
        );
        await context.SaveChangesAsync();

        // ==========================================
        // 9. PROMOTIONS
        // ==========================================
        context.Promotions.AddRange(
            new Promotion
            {
                Code = "MILKYNEW",
                Description = "Giáº£m 20% cho khÃ¡ch hÃ ng má»›i tráº£i nghiá»‡m vÅ© trá»¥ Milkyverse",
                DiscountPercent = 20,
                DiscountAmount = 0,
                MinOrderValue = 50000,
                MaxUsage = 500,
                UsedCount = 12,
                StartDate = DateTime.UtcNow.AddDays(-10),
                EndDate = DateTime.UtcNow.AddMonths(3),
                IsActive = true
            },
            new Promotion
            {
                Code = "FREESHIP",
                Description = "Miá»…n phÃ­ váº­n chuyá»ƒn 15.000Ä‘ cho Ä‘Æ¡n hÃ ng tá»« 99.000Ä‘",
                DiscountPercent = 0,
                DiscountAmount = 15000,
                MinOrderValue = 99000,
                MaxUsage = 1000,
                UsedCount = 45,
                StartDate = DateTime.UtcNow.AddDays(-10),
                EndDate = DateTime.UtcNow.AddMonths(6),
                IsActive = true
            },
            new Promotion
            {
                Code = "COMBOANVAT",
                Description = "Giáº£m thÃªm 25.000Ä‘ cho hÃ³a Ä‘Æ¡n cÃ³ mÃ³n Äƒn váº·t vÃ  trÃ  sá»¯a tá»« 150.000Ä‘",
                DiscountPercent = 0,
                DiscountAmount = 25000,
                MinOrderValue = 150000,
                MaxUsage = 300,
                UsedCount = 19,
                StartDate = DateTime.UtcNow.AddDays(-5),
                EndDate = DateTime.UtcNow.AddMonths(2),
                IsActive = true
            }
        );
        await context.SaveChangesAsync();

        // ==========================================
        // 10. REAL ORDERS WITH FOOD & COMBOS FOR ALL ROLES
        // ==========================================
        // 10.1 Order 1: Completed order (ÄÃ£ giao thÃ nh cÃ´ng)
        var sampleOrder1 = new Order
        {
            OrderCode = "MV" + DateTime.UtcNow.ToString("yyyyMMdd") + "001",
            UserId = customer.Id,
            Subtotal = 164000,
            DiscountAmount = 15000,
            ShippingFee = 15000,
            TotalAmount = 164000,
            Status = "Completed",
            PaymentStatus = "Paid",
            PaymentMethod = "VIETQR",
            CustomerName = customer.FullName,
            CustomerPhone = customer.PhoneNumber,
            ShippingAddress = customer.Address,
            Note = "Giao giá» hÃ nh chÃ­nh, nhiá»u Ä‘Ã¡ riÃªng, tÆ°Æ¡ng á»›t thÃªm",
            CreatedAt = DateTime.UtcNow.AddHours(-4)
        };
        context.Orders.Add(sampleOrder1);
        await context.SaveChangesAsync();

        var detail1_1 = new OrderDetail
        {
            OrderId = sampleOrder1.Id,
            ProductId = p1.Id,
            ProductName = p1.Name,
            ItemType = "DRINK",
            Size = "L",
            SugarLevel = "50%",
            IceLevel = "70%",
            UnitPrice = 52000,
            Quantity = 1,
            TotalPrice = 62000,
            CustomNotes = "Ãt ngá»t thanh mÃ¡t"
        };
        var detail1_2 = new OrderDetail
        {
            OrderId = sampleOrder1.Id,
            ProductName = "CÃ¡ ViÃªn ChiÃªn Tháº­p Cáº©m Máº¹t Lá»›n",
            ItemType = "FOOD",
            Size = "Standard",
            SpicyLevel = "Cay nháº¹ (Cáº¥p 1)",
            DippingSauce = "TÆ°Æ¡ng Ä‘en & TÆ°Æ¡ng á»›t xÃ o tá»i",
            PortionSize = "1 máº¹t lá»›n",
            UnitPrice = 65000,
            Quantity = 1,
            TotalPrice = 65000,
            CustomNotes = "Nhiá»u dÆ°a leo vÃ  tÆ°Æ¡ng Ä‘en xÃ o"
        };
        var detail1_3 = new OrderDetail
        {
            OrderId = sampleOrder1.Id,
            ProductName = "BÃ¡nh TrÃ¡ng Trá»™n Milkyverse Äáº·c Biá»‡t",
            ItemType = "FOOD",
            Size = "Standard",
            SpicyLevel = "Cay vá»«a (Cáº¥p 2)",
            DippingSauce = "Sá»‘t bÃ² sa táº¿",
            PortionSize = "Pháº§n lá»›n",
            UnitPrice = 35000,
            Quantity = 1,
            TotalPrice = 35000,
            CustomNotes = "Nhiá»u xoÃ i vÃ  rau rÄƒm"
        };
        context.OrderDetails.AddRange(detail1_1, detail1_2, detail1_3);
        await context.SaveChangesAsync();

        context.OrderItemOptions.Add(new OrderItemOption
        {
            OrderDetailId = detail1_1.Id,
            ToppingId = topPearl.Id,
            ToppingName = topPearl.Name,
            Price = 10000,
            Quantity = 1
        });

        context.OrderStatusHistories.AddRange(
            new OrderStatusHistory { OrderId = sampleOrder1.Id, Status = "Pending", Note = "KhÃ¡ch hÃ ng Ä‘áº·t Ä‘Æ¡n thanh toÃ¡n VietQR", CreatedAt = DateTime.UtcNow.AddHours(-4) },
            new OrderStatusHistory { OrderId = sampleOrder1.Id, Status = "Confirmed", Note = "Quáº§y Ä‘Ã£ xÃ¡c nháº­n Ä‘Æ¡n hÃ ng", CreatedAt = DateTime.UtcNow.AddHours(-3).AddMinutes(50) },
            new OrderStatusHistory { OrderId = sampleOrder1.Id, Status = "Preparing", Note = "Báº¿p & quáº§y Ä‘ang lÃ m mÃ³n vÃ  pha cháº¿", CreatedAt = DateTime.UtcNow.AddHours(-3).AddMinutes(40) },
            new OrderStatusHistory { OrderId = sampleOrder1.Id, Status = "Delivering", Note = "Shipper nháº­n Ä‘Æ¡n vÃ  Ä‘ang giao", CreatedAt = DateTime.UtcNow.AddHours(-3).AddMinutes(20) },
            new OrderStatusHistory { OrderId = sampleOrder1.Id, Status = "Completed", Note = "Giao hÃ ng thÃ nh cÃ´ng tá»›i ngÆ°á»i nháº­n", CreatedAt = DateTime.UtcNow.AddHours(-3) }
        );

        // 10.2 Order 2: In Delivering (Äang giao hÃ ng - COD - phÃ¢n cÃ´ng cho Shipper)
        var sampleOrder2 = new Order
        {
            OrderCode = "MV" + DateTime.UtcNow.ToString("yyyyMMdd") + "002",
            UserId = customer.Id,
            Subtotal = 114000,
            DiscountAmount = 0,
            ShippingFee = 15000,
            TotalAmount = 129000,
            Status = "Delivering",
            PaymentStatus = "Pending",
            PaymentMethod = "COD",
            CustomerName = "Tráº§n Thá»‹ Mai PhÆ°Æ¡ng",
            CustomerPhone = "0933445566",
            ShippingAddress = "TÃ²a nhÃ  Bitexco, 2 Háº£i Triá»u, Báº¿n NghÃ©, Quáº­n 1, TP.HCM",
            Note = "Gá»i trÆ°á»›c khi Ä‘áº¿n 5 phÃºt, thanh toÃ¡n COD tiá»n máº·t",
            CreatedAt = DateTime.UtcNow.AddMinutes(-45)
        };
        context.Orders.Add(sampleOrder2);
        await context.SaveChangesAsync();

        var detail2_1 = new OrderDetail
        {
            OrderId = sampleOrder2.Id,
            ProductName = "ChÃ¢n GÃ  RÃºt XÆ°Æ¡ng Sá»‘t ThÃ¡i Cay GiÃ²n",
            ItemType = "FOOD",
            Size = "Standard",
            SpicyLevel = "Cay vá»«a (Cáº¥p 3)",
            DippingSauce = "NÆ°á»›c sá»‘t ThÃ¡i chua cay",
            PortionSize = "1 pháº§n lá»›n",
            UnitPrice = 69000,
            Quantity = 1,
            TotalPrice = 69000,
            CustomNotes = "Nhiá»u cÃ³c bao tá»­ giÃ²n"
        };
        var detail2_2 = new OrderDetail
        {
            OrderId = sampleOrder2.Id,
            ProductName = "TrÃ  Sá»¯a Milkyverse Signature",
            ItemType = "DRINK",
            Size = "M",
            SugarLevel = "70%",
            IceLevel = "100%",
            UnitPrice = 45000,
            Quantity = 1,
            TotalPrice = 45000,
            CustomNotes = "Chuáº©n vá»‹"
        };
        context.OrderDetails.AddRange(detail2_1, detail2_2);
        await context.SaveChangesAsync();

        context.OrderStatusHistories.AddRange(
            new OrderStatusHistory { OrderId = sampleOrder2.Id, Status = "Pending", Note = "ÄÆ¡n má»›i COD", CreatedAt = DateTime.UtcNow.AddMinutes(-45) },
            new OrderStatusHistory { OrderId = sampleOrder2.Id, Status = "Confirmed", Note = "Quáº§y Ä‘Ã£ duyá»‡t", CreatedAt = DateTime.UtcNow.AddMinutes(-40) },
            new OrderStatusHistory { OrderId = sampleOrder2.Id, Status = "Preparing", Note = "Báº¿p chiÃªn chÃ¢n gÃ  vÃ  quáº§y láº¯c trÃ ", CreatedAt = DateTime.UtcNow.AddMinutes(-35) },
            new OrderStatusHistory { OrderId = sampleOrder2.Id, Status = "Delivering", Note = "BÃ n giao Shipper HoÃ ng Giao HÃ ng mang Ä‘i", CreatedAt = DateTime.UtcNow.AddMinutes(-15) }
        );

        // Shipper assignment
        context.DeliveryAssignments.Add(new DeliveryAssignment
        {
            OrderId = sampleOrder2.Id,
            ShipperId = shipper.Id,
            AssignedAt = DateTime.UtcNow.AddMinutes(-20),
            PickedUpAt = DateTime.UtcNow.AddMinutes(-15),
            Status = "InTransit",
            CodAmount = 129000,
            IsCodCollected = false,
            CodReconciled = false,
            Notes = "KhÃ¡ch dáº·n Ä‘á»©ng sáº£nh chá» táº¡i Bitexco"
        });

        // 10.3 Order 3: Pending Order (Chá» báº¿p / quáº§y xÃ¡c nháº­n)
        var sampleOrder3 = new Order
        {
            OrderCode = "MV" + DateTime.UtcNow.ToString("yyyyMMdd") + "003",
            UserId = customer.Id,
            Subtotal = 109000,
            DiscountAmount = 0,
            ShippingFee = 15000,
            TotalAmount = 124000,
            Status = "Pending",
            PaymentStatus = "Pending",
            PaymentMethod = "COD",
            CustomerName = "Nguyá»…n VÄƒn HÃ¹ng",
            CustomerPhone = "0912348899",
            ShippingAddress = "45 Nguyá»…n Thá»‹ Minh Khai, PhÆ°á»ng Báº¿n NghÃ©, Quáº­n 1, TP.HCM",
            Note = "Giao gáº¥p trÆ°á»›c 12h trÆ°a",
            CreatedAt = DateTime.UtcNow.AddMinutes(-10)
        };
        context.Orders.Add(sampleOrder3);
        await context.SaveChangesAsync();

        var detail3_1 = new OrderDetail
        {
            OrderId = sampleOrder3.Id,
            ProductName = "Combo SiÃªu Cay: MÃ¬ Cay HÃ n Quá»‘c 7 Cáº¥p Äá»™ + TrÃ  Ã” Long NÆ°á»›ng KhÃ³i",
            ItemType = "COMBO",
            Size = "Standard",
            SpicyLevel = "Cáº¥p Ä‘á»™ 3 (Cay vá»«a)",
            DippingSauce = "Muá»‘i á»›t chanh",
            PortionSize = "1 pháº§n combo",
            UnitPrice = 109000,
            Quantity = 1,
            TotalPrice = 109000,
            CustomNotes = "MÃ¬ cay cáº¥p 3, trÃ  Ã­t ngá»t 50%"
        };
        context.OrderDetails.Add(detail3_1);

        context.OrderStatusHistories.Add(new OrderStatusHistory
        {
            OrderId = sampleOrder3.Id,
            Status = "Pending",
            Note = "ÄÆ¡n má»›i nháº­n trÃªn há»‡ thá»‘ng MilkyVerse",
            CreatedAt = DateTime.UtcNow.AddMinutes(-10)
        });

        
        // ==========================================
        // 11. INITIAL PRODUCT REVIEWS IN DATABASE
        // ==========================================
        if (!context.ProductReviews.Any())
        {
            var sampleCustomer = await context.Users.FirstOrDefaultAsync(u => u.Role == "Customer") ?? admin;
            var revProduct1 = products.FirstOrDefault(p => p.Slug == "tra-sua-tran-chau-den") ?? p1;
            var revProduct2 = products.FirstOrDefault(p => p.Slug.Contains("mi-cay")) ?? p1;
            var revProduct3 = products.FirstOrDefault(p => p.Slug.Contains("oolong")) ?? p1;
            var revProduct4 = products.FirstOrDefault(p => p.Slug.Contains("ca-vien")) ?? p1;
            var revProduct5 = products.FirstOrDefault(p => p.Slug.Contains("combo")) ?? p1;

            var initialReviews = new List<ProductReview>
            {
                new()
                {
                    ProductId = revProduct1.Id,
                    UserId = sampleCustomer.Id,
                    UserName = "Trần Bảo Ngọc",
                    UserAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                    Rating = 5,
                    Verdict = "Rất ngon / Chuẩn vị",
                    Comment = "Trà sữa nướng trân châu hoàng kim đỉnh chóp! Trân châu mềm dẻo thấm vị đường đen, vị trà đậm đà không bị ngọt gắt.",
                    IsVerifiedPurchase = true,
                    CreatedAt = DateTime.UtcNow.AddHours(-3)
                },
                new()
                {
                    ProductId = revProduct2.Id,
                    UserId = sampleCustomer.Id,
                    UserName = "Lê Minh Quân",
                    UserAvatar = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
                    Rating = 5,
                    Verdict = "Hương vị đậm đà",
                    Comment = "Mì cay 7 cấp độ ăn kèm trà dâu macchiato là combo chân ái luôn. Cửa hàng giao nhanh đúng 20 phút là có hàng nóng hổi.",
                    IsVerifiedPurchase = true,
                    CreatedAt = DateTime.UtcNow.AddDays(-1)
                },
                new()
                {
                    ProductId = revProduct3.Id,
                    UserId = sampleCustomer.Id,
                    UserName = "Hoàng Yến Nhi",
                    UserAvatar = "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
                    Rating = 5,
                    Verdict = "Cực kỳ hài lòng",
                    Comment = "Món signature hôm nay ngon xuất sắc, lớp kem cheese béo mặn sánh mịn, uống kèm trân châu 3Q giòn sần sật cực mê!",
                    IsVerifiedPurchase = true,
                    CreatedAt = DateTime.UtcNow.AddDays(-2)
                },
                new()
                {
                    ProductId = revProduct4.Id,
                    UserId = sampleCustomer.Id,
                    UserName = "Đặng Tuấn Anh",
                    UserAvatar = "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80",
                    Rating = 5,
                    Verdict = "Đáng đồng tiền",
                    Comment = "Cá viên chiên mẹt thập cẩm sốt Thái đậm đà, nước sốt chấm thần thánh ăn cuốn miệng dã man. 5 sao cho chất lượng phục vụ!",
                    IsVerifiedPurchase = true,
                    CreatedAt = DateTime.UtcNow.AddDays(-3)
                },
                new()
                {
                    ProductId = revProduct5.Id,
                    UserId = sampleCustomer.Id,
                    UserName = "Nguyễn Thảo Ly",
                    UserAvatar = "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
                    Rating = 5,
                    Verdict = "Combo siêu tiết kiệm",
                    Comment = "Combo ăn kèm vừa no bụng vừa tiết kiệm được 25k, trà sữa đậm vị trà còn đồ ăn vặt thì giao đến vẫn nóng giòn!",
                    IsVerifiedPurchase = true,
                    CreatedAt = DateTime.UtcNow.AddDays(-4)
                }
            };

            context.ProductReviews.AddRange(initialReviews);
            await context.SaveChangesAsync();
        }

        await context.SaveChangesAsync();
    }
}

