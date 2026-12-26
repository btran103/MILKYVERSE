# MilkyVerse Automation Tests (Selenium 4 + TestNG)

Bộ kiểm thử tự động E2E cho hệ thống **MilkyVerse** sử dụng **Java 17+**, **Selenium WebDriver 4** (tích hợp Selenium Manager tự tải ChromeDriver), **TestNG**, và kiến trúc **Page Object Model (POM)**.

## Cấu trúc thư mục
- `pom.xml`: Khai báo dependencies (`selenium-java`, `testng`, `maven-surefire-plugin`).
- `testng.xml`: Định nghĩa 5 nhóm test suite chính:
  1. `AuthTest` — Kiểm tra trang chủ, đăng nhập sai mật khẩu, đăng nhập Customer, đăng nhập Admin.
  2. `MenuAndCartTest` — Kiểm tra tải thực đơn, tìm kiếm, sắp xếp, thêm nhanh vào giỏ và xóa giỏ.
  3. `DiyStudioTest` — Kiểm tra trang DIY Drink Studio, tùy chỉnh Size/Đường và thêm vào giỏ.
  4. `AiBaristaTest` — Kiểm tra chatbot Milky AI Barista (chào hỏi đúng ý + tốc độ phản hồi + gợi ý theo ngân sách).
  5. `CheckoutGuardTest` — Kiểm tra chặn guest vào `/checkout` và luồng khách hàng vào trang thanh toán.

## Cách chạy

### 1. Khởi động Backend & Frontend trước khi chạy E2E
- Backend ASP.NET Core: `http://localhost:5000`
- Frontend Angular: `http://localhost:3000` (`npm start` trong thư mục `frontend/`)

### 2. Chạy toàn bộ bộ test (có giao diện Chrome)
```bash
cd automation-tests
mvn test
```

### 3. Chạy ở chế độ Headless (không mở cửa sổ trình duyệt)
```bash
mvn test -Dheadless=true
```

### 4. Chạy với URL hoặc tài khoản tùy chỉnh
```bash
mvn test -DbaseUrl=http://localhost:3000 -Dheadless=true -DcustomerEmail=khachhang@milkyverse.com -DcustomerPassword=Customer@123
```

### 5. Chỉ biên dịch kiểm tra cú pháp
```bash
mvn test-compile
```

> Khi có test case fail, ảnh chụp màn hình tự động được lưu vào `target/screenshots/`.
