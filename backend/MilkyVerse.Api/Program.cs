using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using MilkyVerse.Api.Data;
using MilkyVerse.Api.Models;
using MilkyVerse.Api.Services;
using MilkyVerse.Api.Services.AI;

// Load root .env.local if present so GEMINI_API_KEY and local secrets work automatically
{
    var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
    for (int i = 0; i < 4 && dir != null; i++, dir = dir.Parent)
    {
        var envFile = Path.Combine(dir.FullName, ".env.local");
        if (File.Exists(envFile))
        {
            foreach (var rawLine in File.ReadAllLines(envFile))
            {
                var line = rawLine.Trim();
                if (string.IsNullOrWhiteSpace(line) || line.StartsWith('#')) continue;
                var eqIdx = line.IndexOf('=');
                if (eqIdx <= 0) continue;
                var k = line[..eqIdx].Trim();
                var v = line[(eqIdx + 1)..].Trim().Trim('"');
                if (!string.IsNullOrWhiteSpace(k) &&
                    !string.IsNullOrWhiteSpace(v) &&
                    string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(k)))
                {
                    Environment.SetEnvironmentVariable(k, v);
                }
            }
            break;
        }
    }
}

var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);
builder.Configuration.AddEnvironmentVariables();
builder.WebHost.UseUrls("http://localhost:5000");

// 1. Controller, MVC Razor Views & JSON serialization
builder.Services.AddControllersWithViews()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
        options.JsonSerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
    });

// 2. Database Context setup (SqlServer / MySQL / SQLite)
var dbProvider = builder.Configuration["DatabaseProvider"] ?? "SqlServer";
var sqlServerConnStr = builder.Configuration.GetConnectionString("SqlServerConnection")
    ?? "Server=localhost;Database=MilkyVerseDb;Trusted_Connection=True;TrustServerCertificate=True;";
var mySqlConnStr = builder.Configuration.GetConnectionString("DefaultConnection") ?? "";
var sqliteConnStr = builder.Configuration.GetConnectionString("FallbackSqlite") ?? "Data Source=milkyverse_local.db";
{
    var sqliteCsb = new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder(sqliteConnStr);
    if (!string.IsNullOrWhiteSpace(sqliteCsb.DataSource) &&
        !sqliteCsb.DataSource.Equals(":memory:", StringComparison.OrdinalIgnoreCase) &&
        !Path.IsPathRooted(sqliteCsb.DataSource))
    {
        var fullSqlitePath = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, sqliteCsb.DataSource));
        var sqliteDir = Path.GetDirectoryName(fullSqlitePath);
        if (!string.IsNullOrWhiteSpace(sqliteDir))
        {
            Directory.CreateDirectory(sqliteDir);
        }
        sqliteCsb.DataSource = fullSqlitePath;
        sqliteConnStr = sqliteCsb.ToString();
    }
}

string activeProvider = "SQLite";
string activeSqlServerConnStr = sqlServerConnStr;

if (dbProvider.Equals("SqlServer", StringComparison.OrdinalIgnoreCase))
{
    // Probe configured server first, then common Windows SQL Server instances
    var candidates = new List<string> { sqlServerConnStr };
    var configuredCsb = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(sqlServerConnStr);
    var dbName = string.IsNullOrWhiteSpace(configuredCsb.InitialCatalog) ? "MilkyVerseDb" : configuredCsb.InitialCatalog;
    foreach (var fallbackServer in new[] { @"localhost\SQLEXPRESS", @".\SQLEXPRESS", @"(localdb)\MSSQLLocalDB", "localhost" })
    {
        var alt = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(sqlServerConnStr)
        {
            DataSource = fallbackServer,
            InitialCatalog = dbName
        };
        var s = alt.ToString();
        if (!candidates.Contains(s, StringComparer.OrdinalIgnoreCase))
            candidates.Add(s);
    }

    foreach (var candidate in candidates)
    {
        try
        {
            var probe = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(candidate)
            {
                InitialCatalog = "master",
                ConnectTimeout = 3
            };
            using var testConn = new Microsoft.Data.SqlClient.SqlConnection(probe.ToString());
            testConn.Open();
            activeSqlServerConnStr = candidate;
            activeProvider = "SqlServer";
            break;
        }
        catch
        {
            // Try next SQL Server instance
        }
    }

    if (activeProvider != "SqlServer")
    {
        Console.WriteLine("[MilkyVerse Warning] Không kết nối được SQL Server (localhost / SQLEXPRESS / LocalDB). Vui lòng kiểm tra dịch vụ SQL Server đang chạy!");
        activeProvider = "SqlServer"; // Keep SqlServer so error is explicit rather than silently creating .db
    }
}
else if (dbProvider.Equals("MySQL", StringComparison.OrdinalIgnoreCase) || dbProvider.Equals("Auto", StringComparison.OrdinalIgnoreCase))
{
    try
    {
        using var testConn = new MySqlConnector.MySqlConnection(mySqlConnStr);
        testConn.Open();
        activeProvider = "MySQL";
    }
    catch
    {
        activeProvider = "SQLite";
        Console.WriteLine("[MilkyVerse Info] Chưa phát hiện dịch vụ MySQL đang chạy tại localhost:3306. Hệ thống chuyển sang cơ sở dữ liệu dự phòng SQLite để bạn có thể chạy thử nghiệm ngay lập tức!");
    }
}

builder.Services.AddDbContext<MilkyVerseDbContext>(options =>
{
    if (activeProvider == "SqlServer")
    {
        Console.WriteLine($"[MilkyVerse Info] Đang kết nối tới SQL Server ({activeSqlServerConnStr})...");
        options.UseSqlServer(activeSqlServerConnStr);
    }
    else if (activeProvider == "MySQL")
    {
        Console.WriteLine("[MilkyVerse Info] Đang kết nối tới MySQL database (milkyverse_db)...");
        options.UseMySql(mySqlConnStr, ServerVersion.AutoDetect(mySqlConnStr));
    }
    else
    {
        Console.WriteLine("[MilkyVerse Info] Đang sử dụng cơ sở dữ liệu SQLite cục bộ (milkyverse_local.db)...");
        options.UseSqlite(sqliteConnStr);
    }
});

// 3. Register Application Services
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IProductService, ProductService>();
builder.Services.AddScoped<IDIYService, DIYService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IInventoryService, InventoryService>();
builder.Services.AddScoped<IAIBaristaService, AIBaristaService>();
builder.Services.AddSingleton<IToolRegistry, ToolRegistry>();
builder.Services.AddSingleton<ISkillLoaderService, SkillLoaderService>();
builder.Services.AddScoped<IConversationService, ConversationService>();
builder.Services.AddScoped<IRagKnowledgeService, RagKnowledgeService>();
builder.Services.AddScoped<IGeminiService, GeminiService>();
builder.Services.AddScoped<IToolExecutionService, ToolExecutionService>();
builder.Services.AddScoped<IMilkyAIOrchestrator, MilkyAIOrchestrator>();
builder.Services.AddScoped<IAgentTool, GetSkillGuideTool>();
builder.Services.AddScoped<IAgentTool, SearchKnowledgeBaseTool>();
builder.Services.AddScoped<IAgentTool, SearchMenuTool>();
builder.Services.AddScoped<IAgentTool, GetProductDetailTool>();
builder.Services.AddScoped<IAgentTool, ListToppingsTool>();
builder.Services.AddScoped<IAgentTool, QuoteDiyDrinkTool>();
builder.Services.AddScoped<IAgentTool, ValidateCouponTool>();
builder.Services.AddScoped<IAgentTool, GetMyOrdersTool>();
builder.Services.AddScoped<IAgentTool, GetOrderStatusTool>();
builder.Services.AddScoped<IAgentTool, AddToCartTool>();
builder.Services.AddScoped<IAdminService, AdminService>();
builder.Services.AddScoped<IAuditLogService, AuditLogService>();
builder.Services.AddScoped<IDeliveryService, DeliveryService>();
builder.Services.AddScoped<ISePayService, SePayService>();
builder.Services.AddHostedService<OnlinePaymentExpirationService>();
builder.Services.AddHttpClient();

// 4. JWT Authentication (Read from Environment Variable JWT_SECRET_KEY / user-secrets / appsettings.Local.json)
var jwtKey = Environment.GetEnvironmentVariable("JWT_SECRET_KEY")
             ?? builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
{
    jwtKey = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") == "Production"
        ? throw new InvalidOperationException("JWT_SECRET_KEY environment variable or Jwt:Key user-secret is required in Production.")
        : "MilkyVerseDevFallbackSecretKey2026ForLocalDevelopmentOnly!";
}
builder.Configuration["Jwt:Key"] = jwtKey;
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "MilkyVerse";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "MilkyVerseUsers";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(AuthPolicies.AdminOnly, policy => policy.RequireRole(Roles.Admin));
    options.AddPolicy(AuthPolicies.StaffOrAdmin, policy => policy.RequireRole(Roles.Admin, Roles.Staff));
    options.AddPolicy(AuthPolicies.CustomerOnly, policy => policy.RequireRole(Roles.Customer));
    options.AddPolicy(AuthPolicies.AuthenticatedUser, policy => policy.RequireAuthenticatedUser());
});

// 4b. Rate Limiting for POST /api/ai/chat (20 requests / minute / userId or IP)
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsync(
            "{\"success\":false,\"message\":\"Bạn đã gửi quá 20 tin nhắn/phút tới AI Barista. Vui lòng đợi ít giây rồi thử lại nhé!\"}",
            cancellationToken);
    };

    options.AddPolicy("AiChatLimit", httpContext =>
    {
        var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var partitionKey = !string.IsNullOrWhiteSpace(userId)
            ? $"user_{userId}"
            : $"ip_{httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous"}";

        return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(1),
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
            QueueLimit = 0
        });
    });
});

// 5. CORS policy
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

// 6. Swagger & OpenAPI with Bearer Authorization
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "MILKYVERSE Web API",
        Version = "v1",
        Description = "Hệ thống REST API cho thương mại điện tử trà sữa MilkyVerse tích hợp AI Barista."
    });
});

var app = builder.Build();

// Configure the HTTP request pipeline
app.UseCors("AllowAll");

app.UseSwagger();
app.UseSwaggerUI(c =>
{
    c.SwaggerEndpoint("/swagger/v1/swagger.json", "MILKYVERSE API v1");
    c.RoutePrefix = "swagger";
});

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Account}/{action=Login}/{id?}");

// 7. Seed sample data on startup
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<MilkyVerseDbContext>();
        await DbInitializer.SeedAsync(context);

        // Ensure AuditLogs table exists for both SQLite and MySQL without requiring manual migration
        try
        {
            if (context.Database.IsSqlite())
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS AuditLogs (
                        Id INTEGER PRIMARY KEY AUTOINCREMENT,
                        ActorUserId INTEGER NULL,
                        ActorName TEXT NOT NULL DEFAULT '',
                        ActorEmail TEXT NOT NULL DEFAULT '',
                        ActorRole TEXT NOT NULL DEFAULT '',
                        Action TEXT NOT NULL DEFAULT '',
                        EntityType TEXT NOT NULL DEFAULT '',
                        EntityId TEXT NOT NULL DEFAULT '',
                        Description TEXT NOT NULL DEFAULT '',
                        IpAddress TEXT NOT NULL DEFAULT '',
                        CreatedAt TEXT NOT NULL
                    );");
            }
            else if (!context.Database.IsSqlServer())
            {
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS AuditLogs (
                        Id INT AUTO_INCREMENT PRIMARY KEY,
                        ActorUserId INT NULL,
                        ActorName VARCHAR(150) NOT NULL DEFAULT '',
                        ActorEmail VARCHAR(150) NOT NULL DEFAULT '',
                        ActorRole VARCHAR(50) NOT NULL DEFAULT '',
                        Action VARCHAR(80) NOT NULL DEFAULT '',
                        EntityType VARCHAR(80) NOT NULL DEFAULT '',
                        EntityId VARCHAR(80) NOT NULL DEFAULT '',
                        Description VARCHAR(1000) NOT NULL DEFAULT '',
                        IpAddress VARCHAR(64) NOT NULL DEFAULT '',
                        CreatedAt DATETIME NOT NULL
                    );");
            }
        }
        catch (Exception auditEx)
        {
            Console.WriteLine($"[MilkyVerse Warning] Không thể đảm bảo bảng AuditLogs: {auditEx.Message}");
        }

        Console.WriteLine("[MilkyVerse Info] Dữ liệu mẫu khởi tạo thành công!");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[MilkyVerse Error] Lỗi khởi tạo database: {ex.Message}");
    }
}

app.Run();
