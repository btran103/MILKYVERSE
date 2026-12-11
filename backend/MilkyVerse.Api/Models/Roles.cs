namespace MilkyVerse.Api.Models;

/// <summary>
/// Hệ thống phân quyền MilkyVerse chỉ gồm đúng 3 vai trò: Admin, Staff, Customer.
/// Staff đảm nhận toàn bộ nghiệp vụ vận hành (POS, KDS, kho FEFO, giao hàng, duyệt đơn, báo cáo vận hành).
/// </summary>
public static class Roles
{
    public const string Admin = "Admin";
    public const string Staff = "Staff";
    public const string Customer = "Customer";

    /// <summary>Chuỗi dùng cho [Authorize(Roles = ...)] – các module nghiệp vụ vận hành.</summary>
    public const string AdminOrStaff = Admin + "," + Staff;

    public static readonly string[] All = { Admin, Staff, Customer };

    /// <summary>Các vai trò cũ đã bị gộp vào Staff (chỉ dùng cho migration dữ liệu).</summary>
    public static readonly string[] LegacyStaffRoles = { "Manager", "WarehouseStaff", "DeliveryStaff" };

    public static bool IsValid(string? role) =>
        !string.IsNullOrWhiteSpace(role) && All.Contains(role.Trim(), StringComparer.OrdinalIgnoreCase);

    /// <summary>Chuẩn hóa về đúng chữ hoa/thường; trả về null nếu không hợp lệ.</summary>
    public static string? Normalize(string? role) =>
        string.IsNullOrWhiteSpace(role) ? null : All.FirstOrDefault(r => string.Equals(r, role.Trim(), StringComparison.OrdinalIgnoreCase));

    public static bool IsAdminOrStaff(string? role) =>
        string.Equals(role, Admin, StringComparison.OrdinalIgnoreCase) || string.Equals(role, Staff, StringComparison.OrdinalIgnoreCase);
}
