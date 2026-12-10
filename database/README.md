# Thư Mục Database MilkyVerse (MySQL 8.0+)

Thư mục này chứa cấu trúc bảng và dữ liệu thực đơn được tách riêng theo từng nhóm để bạn dễ quản lý và import:

| Thứ tự | File SQL | Nội dung |
|---|---|---|
| 1 | `00_schema.sql` | Toàn bộ **27 bảng** + 7 tài khoản phân quyền + nguyên liệu kho + topping + công thức + khuyến mãi + đánh giá mẫu |
| 2 | `01_thuc_uong.sql` | **Thức uống (`DRINK`)**: 12 danh mục & 163 món đồ uống |

## Cách Import nhanh vào MySQL
Chạy lần lượt theo thứ tự `00_schema.sql` → `01_thuc_uong.sql` trong MySQL Workbench hoặc phpMyAdmin.
File thức uống đã kèm `USE milkyverse_db;` và `INSERT IGNORE` nên có thể chạy bổ sung độc lập mà không bị trùng dữ liệu.
