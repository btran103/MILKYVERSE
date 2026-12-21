using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MilkyVerse.Api.DTOs;
using MilkyVerse.Api.Models;
using MilkyVerse.Api.Services;

namespace MilkyVerse.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = AuthPolicies.StaffOrAdmin)]
public class DeliveryController : ControllerBase
{
    private readonly IDeliveryService _deliveryService;
    private readonly IAuditLogService? _auditLog;

    public DeliveryController(IDeliveryService deliveryService, IAuditLogService? auditLog = null)
    {
        _deliveryService = deliveryService;
        _auditLog = auditLog;
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var shipperId))
        {
            return Unauthorized(ApiResponse<ShipperDashboardDto>.Fail("Không xác định được danh tính shipper."));
        }

        var result = await _deliveryService.GetShipperDashboardAsync(shipperId);
        return Ok(result);
    }

    [HttpGet("assigned")]
    [Authorize(Roles = Roles.AdminOrStaff)]
    public async Task<IActionResult> GetAssignedOrders()
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var shipperId))
        {
            return Unauthorized(ApiResponse<List<OrderResponse>>.Fail("Không xác định được danh tính shipper."));
        }

        var result = await _deliveryService.GetAssignedOrdersAsync(shipperId);
        return Ok(result);
    }

    [HttpGet("available")]
    [Authorize(Roles = Roles.AdminOrStaff)]
    public async Task<IActionResult> GetAvailableOrders()
    {
        var result = await _deliveryService.GetReadyForPickupPoolAsync();
        return Ok(result);
    }

    [HttpPost("orders/{orderId:int}/claim")]
    [Authorize(Roles = Roles.AdminOrStaff)]
    public async Task<IActionResult> ClaimOrder(int orderId, [FromBody] UpdateDeliveryStatusRequest? request = null)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var shipperId))
        {
            return Unauthorized(ApiResponse<bool>.Fail("Không xác định được danh tính shipper."));
        }

        var result = await _deliveryService.ClaimOrderForDeliveryAsync(shipperId, orderId, request?.Notes);
        if (!result.Success)
        {
            if (result.Message.StartsWith("FORBIDDEN:", StringComparison.Ordinal))
            {
                return StatusCode(403, result);
            }
            return BadRequest(result);
        }
        return Ok(result);
    }

    [HttpPost("assign")]
    public async Task<IActionResult> AssignShipper([FromBody] AssignShipperRequest request)
    {
        int? actorId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var uid) ? uid : null;
        var actorName = User.FindFirstValue(ClaimTypes.Name);
        var actorRole = User.FindFirstValue(ClaimTypes.Role);

        var result = await _deliveryService.AssignShipperAsync(request, actorId, actorName, actorRole);
        if (!result.Success) return BadRequest(result);

        if (_auditLog != null)
        {
            await _auditLog.LogAsync(
                User,
                "ASSIGN_SHIPPER",
                "Order",
                request.OrderId.ToString(),
                $"Phân công shipper #{request.ShipperId} giao đơn #{request.OrderId}",
                HttpContext?.Connection?.RemoteIpAddress?.ToString());
        }
        return Ok(result);
    }

    [HttpPut("orders/{orderId:int}/status")]
    public async Task<IActionResult> UpdateDeliveryStatus(int orderId, [FromBody] UpdateDeliveryStatusRequest request)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var shipperId))
        {
            return Unauthorized(ApiResponse<bool>.Fail("Không xác định được danh tính shipper."));
        }

        var result = await _deliveryService.UpdateDeliveryStatusAsync(shipperId, orderId, request);
        if (!result.Success)
        {
            if (result.Message.StartsWith("FORBIDDEN:", StringComparison.Ordinal))
            {
                return StatusCode(403, result);
            }
            return BadRequest(result);
        }

        if (_auditLog != null)
        {
            await _auditLog.LogAsync(
                User,
                "UPDATE_DELIVERY_STATUS",
                "Order",
                orderId.ToString(),
                $"Cập nhật giao hàng đơn #{orderId} sang '{request.Status}' (COD Collected={request.IsCodCollected})",
                HttpContext?.Connection?.RemoteIpAddress?.ToString());
        }
        return Ok(result);
    }

    [HttpPost("reconcile-cod")]
    public async Task<IActionResult> ReconcileCod([FromBody] ReconcileCodRequest request)
    {
        var result = await _deliveryService.ReconcileCodAsync(request);
        if (!result.Success) return BadRequest(result);

        if (_auditLog != null)
        {
            var idsStr = request.OrderIds != null ? string.Join(",", request.OrderIds) : string.Empty;
            await _auditLog.LogAsync(
                User,
                "RECONCILE_COD",
                "Order",
                idsStr,
                $"Đối soát tiền COD các đơn: [{idsStr}]",
                HttpContext?.Connection?.RemoteIpAddress?.ToString());
        }
        return Ok(result);
    }
}
