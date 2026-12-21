using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MilkyVerse.Api.DTOs;
using MilkyVerse.Api.Models;
using MilkyVerse.Api.Services;

namespace MilkyVerse.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ProductsController : ControllerBase
{
    private readonly IProductService _productService;
    private readonly IAuditLogService? _auditLog;

    public ProductsController(IProductService productService, IAuditLogService? auditLog = null)
    {
        _productService = productService;
        _auditLog = auditLog;
    }

    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories()
    {
        var result = await _productService.GetCategoriesAsync();
        return Ok(result);
    }

    [HttpGet]
    public async Task<IActionResult> GetProducts(
        [FromQuery] int? categoryId,
        [FromQuery] string? search,
        [FromQuery] decimal? minPrice,
        [FromQuery] decimal? maxPrice,
        [FromQuery] string? sortBy,
        [FromQuery] string? productType)
    {
        var result = await _productService.GetProductsAsync(categoryId, search, minPrice, maxPrice, sortBy, productType);
        return Ok(result);
    }

    [HttpGet("slug/{slug}")]
    public async Task<IActionResult> GetBySlug(string slug)
    {
        var result = await _productService.GetProductBySlugAsync(slug);
        if (!result.Success) return NotFound(result);
        return Ok(result);
    }

    [HttpGet("reviews/recent")]
    public async Task<IActionResult> GetRecentReviews([FromQuery] int limit = 10)
    {
        var result = await _productService.GetAllRecentReviewsAsync(limit);
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var result = await _productService.GetProductByIdAsync(id);
        if (!result.Success) return NotFound(result);
        return Ok(result);
    }

    [HttpGet("toppings")]
    public async Task<IActionResult> GetToppings()
    {
        var result = await _productService.GetToppingsAsync();
        return Ok(result);
    }

    [HttpPost]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> Create([FromBody] CreateProductRequest request)
    {
        var result = await _productService.CreateProductAsync(request);
        if (result.Success && _auditLog != null)
        {
            await _auditLog.LogAsync(
                User,
                "CREATE_PRODUCT",
                "Product",
                result.Data?.Id.ToString(),
                $"Tạo sản phẩm mới '{request.Name}' (Giá: {request.BasePrice:N0}đ)",
                HttpContext?.Connection?.RemoteIpAddress?.ToString());
        }
        return Ok(result);
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateProductRequest request)
    {
        var result = await _productService.UpdateProductAsync(id, request);
        if (!result.Success) return NotFound(result);

        if (_auditLog != null)
        {
            await _auditLog.LogAsync(
                User,
                "UPDATE_PRODUCT",
                "Product",
                id.ToString(),
                $"Cập nhật sản phẩm #{id} ('{request.Name}', Giá: {request.BasePrice:N0}đ)",
                HttpContext?.Connection?.RemoteIpAddress?.ToString());
        }
        return Ok(result);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    public async Task<IActionResult> Delete(int id)
    {
        var result = await _productService.DeleteProductAsync(id);
        if (!result.Success) return NotFound(result);

        if (_auditLog != null)
        {
            await _auditLog.LogAsync(
                User,
                "DELETE_PRODUCT",
                "Product",
                id.ToString(),
                $"Xóa/ẩn sản phẩm #{id}",
                HttpContext?.Connection?.RemoteIpAddress?.ToString());
        }
        return Ok(result);
    }

    [HttpGet("{id:int}/reviews")]
    public async Task<IActionResult> GetReviews(int id)
    {
        var result = await _productService.GetReviewsAsync(id);
        return Ok(result);
    }

    [HttpPost("{id:int}/reviews")]
    [Authorize]
    public async Task<IActionResult> AddReview(int id, [FromBody] CreateProductReviewRequest request)
    {
        var userIdStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int userId = int.TryParse(userIdStr, out var parsedId) ? parsedId : 0;
        var userName = User.FindFirstValue(ClaimTypes.Name) ?? "Khách Hàng MilkyVerse";
        var userAvatar = User.FindFirstValue("avatarUrl");

        var result = await _productService.AddReviewAsync(id, userId, userName, userAvatar, request);
        if (!result.Success) return BadRequest(result);
        return Ok(result);
    }
}

[ApiController]
[Route("api/[controller]")]
public class CategoriesController : ControllerBase
{
    private readonly IProductService _productService;

    public CategoriesController(IProductService productService)
    {
        _productService = productService;
    }

    [HttpGet]
    public async Task<IActionResult> GetCategories()
    {
        var result = await _productService.GetCategoriesAsync();
        return Ok(result);
    }
}
