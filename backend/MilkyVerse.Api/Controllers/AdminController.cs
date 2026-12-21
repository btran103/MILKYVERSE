using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MilkyVerse.Api.DTOs;
using MilkyVerse.Api.Models;
using MilkyVerse.Api.Services;

namespace MilkyVerse.Api.Controllers;

/// <summary>
/// Cổng quản trị và vận hành với Policy-Based Authorization chặt chẽ:
/// - AdminOnly: Dashboard tài chính/doanh thu/lợi nhuận, Quản lý tài khoản &amp; phân quyền, Tạo/sửa danh mục nguyên liệu chuẩn, Tạo khuyến mãi, Xem AuditLog.
/// - StaffOrAdmin: Staff Dashboard vận hành, Xem kho &amp; lập phiếu nhập/kiểm kê/điều chỉnh tồn kho trong phạm vi cấp quyền, Xem khuyến mãi/khách hàng/shipper.
/// </summary>
[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = AuthPolicies.StaffOrAdmin)]
public class AdminController : ControllerBase
{
    private readonly IAdminService _adminService;
    private readonly IInventoryService _inventoryService;
    private readonly IDeliveryService _deliveryService;
    private readonly IOrderService _orderService;
    private readonly IAuditLogService _auditLog;

    public AdminController(
        IAdminService adminService,
        IInventoryService inventoryService,
        IDeliveryService deliveryService,
        IOrderService orderService,
        IAuditLogService auditLog)
    {
        _adminService = adminService;
        _inventoryService = inventoryService;
        _deliveryService = deliveryService;
        _orderService = orderService;
        _auditLog = auditLog;
    }

    private string? ClientIp => HttpContext?.Connection?.RemoteIpAddress?.ToString();

    // =========================================================================
    // ADMIN-ONLY DASHBOARD & AUDIT LOGS
    // =========================================================================

    [HttpGet("dashboard")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> GetDashboard()
    {
        var result = await _adminService.GetDashboardSummaryAsync();
        return Ok(result);
    }

    [HttpGet("audit-logs")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> GetAuditLogs(
        [FromQuery] string? action,
        [FromQuery] string? role,
        [FromQuery] string? search,
        [FromQuery] int limit = 150)
    {
        var result = await _auditLog.GetLogsAsync(action, role, search, limit);
        return Ok(result);
    }

    // =========================================================================
    // STAFF OPERATIONAL DASHBOARD (Không lộ doanh thu/lợi nhuận nội bộ của Admin)
    // =========================================================================

    [HttpGet("staff-dashboard")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetStaffDashboard()
    {
        var ordersRes = await _orderService.GetOrdersAsync(null);
        var ingredientsRes = await _inventoryService.GetIngredientsAsync();

        var allOrders = ordersRes.Data ?? new List<OrderResponse>();
        var allIngredients = ingredientsRes.Data ?? new List<IngredientDto>();

        var pendingCount = allOrders.Count(o =>
            o.Status == OrderWorkflow.StatusPending || o.Status == OrderWorkflow.StatusPendingConfirmation);
        var confirmedCount = allOrders.Count(o => o.Status == OrderWorkflow.StatusConfirmed);
        var preparingCount = allOrders.Count(o => o.Status == OrderWorkflow.StatusPreparing);
        var readyCount = allOrders.Count(o => o.Status == OrderWorkflow.StatusReadyForPickup);
        var deliveringCount = allOrders.Count(o => o.Status == OrderWorkflow.StatusDelivering);
        var completedTodayCount = allOrders.Count(o =>
            (o.Status == OrderWorkflow.StatusDelivered || o.Status == OrderWorkflow.StatusCompleted) &&
            o.CreatedAt.Date == DateTime.UtcNow.Date);
        var unpaidCount = allOrders.Count(o =>
            !OrderWorkflow.IsPaid(o.PaymentStatus) &&
            o.Status != OrderWorkflow.StatusCancelled &&
            o.Status != OrderWorkflow.StatusRejected);

        var lowStockIngredients = allIngredients
            .Where(i => i.CurrentStock <= i.MinAlertThreshold)
            .OrderBy(i => i.CurrentStock)
            .Take(10)
            .ToList();

        var activeOrders = allOrders
            .Where(o => o.Status != OrderWorkflow.StatusDelivered
                     && o.Status != OrderWorkflow.StatusCompleted
                     && o.Status != OrderWorkflow.StatusCancelled
                     && o.Status != OrderWorkflow.StatusRejected)
            .Take(12)
            .ToList();

        return Ok(ApiResponse<object>.Ok(new
        {
            pendingCount,
            confirmedCount,
            preparingCount,
            readyCount,
            deliveringCount,
            completedTodayCount,
            unpaidCount,
            lowStockCount = lowStockIngredients.Count,
            totalIngredients = allIngredients.Count,
            lowStockIngredients,
            activeOrders
        }));
    }

    // =========================================================================
    // ADMIN-ONLY USER & ROLE MANAGEMENT
    // =========================================================================

    [HttpGet("users")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> GetUsers([FromQuery] string? role)
    {
        var result = await _adminService.GetUsersAsync(role);
        return Ok(result);
    }

    [HttpPost("users/employee")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> CreateEmployee([FromBody] CreateUserRequest request)
    {
        var result = await _adminService.CreateEmployeeAsync(request);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "CREATE_ACCOUNT",
            "User",
            result.Data?.Id.ToString(),
            $"Tạo tài khoản '{request.Email}' với vai trò '{request.Role}'",
            ClientIp);

        return Ok(result);
    }

    [HttpPut("users/{userId:int}/role")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> UpdateUserRole(int userId, [FromBody] UpdateUserRoleRequest request)
    {
        var result = await _adminService.UpdateUserRoleAsync(userId, request);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "UPDATE_USER_ROLE",
            "User",
            userId.ToString(),
            $"Cập nhật phân quyền tài khoản #{userId} sang vai trò '{request.Role}' (IsActive={request.IsActive})",
            ClientIp);

        return Ok(result);
    }

    [HttpPut("users/{userId:int}")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> UpdateUserDetails(int userId, [FromBody] UpdateUserDetailsRequest request)
    {
        var result = await _adminService.UpdateUserDetailsAsync(userId, request);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "UPDATE_USER_DETAILS",
            "User",
            userId.ToString(),
            $"Cập nhật thông tin tài khoản #{userId} ({request.FullName}, Role={request.Role}, IsActive={request.IsActive})",
            ClientIp);

        return Ok(result);
    }

    // =========================================================================
    // INVENTORY & INGREDIENTS
    // =========================================================================

    [HttpGet("ingredients")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetIngredients()
    {
        var result = await _inventoryService.GetIngredientsAsync();
        return Ok(result);
    }

    [HttpPost("ingredients")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> CreateIngredient([FromBody] IngredientDto dto)
    {
        var result = await _inventoryService.CreateIngredientAsync(dto);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "CREATE_INGREDIENT",
            "Ingredient",
            result.Data?.Id.ToString(),
            $"Thêm nguyên liệu mới '{dto.Name}' (Đơn vị: {dto.Unit}, Giá vốn: {dto.UnitCost:N0}đ)",
            ClientIp);

        return Ok(result);
    }

    [HttpPut("ingredients/{id:int}")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> UpdateIngredient(int id, [FromBody] IngredientDto dto)
    {
        var result = await _inventoryService.UpdateIngredientAsync(id, dto);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "UPDATE_INGREDIENT",
            "Ingredient",
            id.ToString(),
            $"Cập nhật định mức nguyên liệu #{id} ('{dto.Name}', Ngưỡng cảnh báo: {dto.MinAlertThreshold}, Giá vốn: {dto.UnitCost:N0}đ)",
            ClientIp);

        return Ok(result);
    }

    [HttpPost("inventory/adjust")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> AdjustStock([FromBody] StockAdjustRequest request)
    {
        var result = await _inventoryService.AdjustStockAsync(request);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "ADJUST_STOCK",
            "Ingredient",
            request.IngredientId.ToString(),
            $"Điều chỉnh tồn kho nguyên liệu #{request.IngredientId}: {request.TransactionType} {request.Quantity} (Ghi chú: {request.Note})",
            ClientIp);

        return Ok(result);
    }

    [HttpGet("inventory/transactions")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetTransactions([FromQuery] int? ingredientId)
    {
        var result = await _inventoryService.GetTransactionsAsync(ingredientId);
        return Ok(result);
    }

    [HttpGet("inventory/batches")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetStockBatches([FromQuery] int? ingredientId)
    {
        var result = await _inventoryService.GetStockBatchesAsync(ingredientId);
        return Ok(result);
    }

    [HttpGet("inventory/receipts")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetPurchaseReceipts()
    {
        var result = await _inventoryService.GetPurchaseReceiptsAsync();
        return Ok(result);
    }

    [HttpPost("inventory/receipts")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> CreatePurchaseReceipt([FromBody] CreatePurchaseReceiptRequest request)
    {
        int? userId = null;
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (int.TryParse(userIdStr, out var id)) userId = id;

        var result = await _inventoryService.CreatePurchaseReceiptAsync(userId, request);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "CREATE_PURCHASE_RECEIPT",
            "PurchaseReceipt",
            result.Data?.Id.ToString(),
            $"Lập phiếu nhập kho NCC '{request.SupplierName}' ({request.Items?.Count ?? 0} dòng hàng)",
            ClientIp);

        return Ok(result);
    }

    [HttpGet("inventory/audits")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetStockAudits()
    {
        var result = await _inventoryService.GetStockAuditsAsync();
        return Ok(result);
    }

    [HttpPost("inventory/audits")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> CreateStockAudit([FromBody] CreateStockAuditRequest request)
    {
        int? userId = null;
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (int.TryParse(userIdStr, out var id)) userId = id;

        var result = await _inventoryService.CreateStockAuditAsync(userId, request);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "CREATE_STOCK_AUDIT",
            "StockAudit",
            result.Data?.Id.ToString(),
            $"Lập phiếu kiểm kê kho ({request.Items?.Count ?? 0} nguyên liệu, ghi chú: {request.Notes})",
            ClientIp);

        return Ok(result);
    }

    // =========================================================================
    // PROMOTIONS, CUSTOMERS & SHIPPERS
    // =========================================================================

    [HttpGet("promotions")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetPromotions()
    {
        var result = await _adminService.GetPromotionsAsync();
        return Ok(result);
    }

    [HttpPost("promotions")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> CreatePromotion([FromBody] PromotionDto dto)
    {
        var result = await _adminService.CreatePromotionAsync(dto);
        if (!result.Success) return BadRequest(result);

        await _auditLog.LogAsync(
            User,
            "CREATE_PROMOTION",
            "Promotion",
            result.Data?.Id.ToString(),
            $"Tạo mã khuyến mãi '{dto.Code}' ({dto.Description})",
            ClientIp);

        return Ok(result);
    }

    [HttpGet("customers")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetCustomers()
    {
        var result = await _adminService.GetCustomersAsync();
        return Ok(result);
    }

    [HttpGet("shippers")]
    [Authorize(Policy = AuthPolicies.StaffOrAdmin)]
    public async Task<IActionResult> GetShippers()
    {
        var result = await _deliveryService.GetAvailableShippersAsync();
        return Ok(result);
    }
}
