# 🌌 MILKYVERSE — Website Thương Mại Điện Tử Trà Sữa Tích Hợp AI

**MILKYVERSE** là nền tảng thương mại điện tử chuyên biệt cho đồ uống trà sữa, tích hợp trí tuệ nhân tạo (AI) nhằm cá nhân hóa trải nghiệm người dùng. Hệ thống hỗ trợ tư vấn đồ uống thông minh, tự thiết kế công thức trà sữa, đặt hàng trực tuyến và quản lý kho nguyên liệu.

## ✨ 1. Chức năng chính

- **AI Barista:** Chatbot AI Agent tích hợp Function Calling (tối ưu tốc độ phản hồi & trả lời đúng trọng tâm), tư vấn đồ uống theo khẩu vị/ngân sách, lọc an toàn dị ứng, hỗ trợ tự pha DIY, thêm giỏ hàng và tra cứu đơn hàng.
- **DIY Drink Studio:** Cho phép khách hàng tự thiết kế ly trà sữa bằng cách lựa chọn kích cỡ, lượng đường, lượng đá và topping.
- **Quản lý thực đơn:** Hiển thị danh mục, tìm kiếm sản phẩm và xem chi tiết đồ uống.
- **Giỏ hàng và thanh toán:** Quản lý giỏ hàng, áp dụng mã giảm giá và đặt hàng trực tuyến (COD & VietQR SePay).
- **Theo dõi đơn hàng:** Xem lịch sử mua hàng và theo dõi trạng thái đơn hàng theo thời gian thực.
- **Quản lý kho nguyên liệu:** Theo dõi số lượng tồn kho, quản lý nhập xuất (FEFO) và cảnh báo nguyên liệu sắp hết.
- **Quản trị hệ thống:** Quản lý sản phẩm, đơn hàng, nhân sự, doanh thu và tồn kho.
- **Xác thực và phân quyền:** Đăng ký (OTP Email), đăng nhập bằng JWT và phân quyền 3 vai trò `Customer`, `Staff`, `Admin`.
- **Kiểm thử tự động:** Kết hợp **Unit Test** (xUnit — 41 test cases) và **Automation Test E2E** (Java + Selenium WebDriver 4 + TestNG theo Page Object Model).

## 🛠️ 2. Công nghệ sử dụng

### Frontend
- Angular 21 (Standalone Components & Signals)
- TypeScript
- HTML5 / CSS3
- Tailwind CSS v4
- Lucide Angular
- Angular Router & Signals State Management

### Backend
- ASP.NET Core Web API
- C#
- Entity Framework Core
- MySQL 8.0+
- SQLite dự phòng khi được cấu hình
- JWT Bearer Authentication
- BCrypt
- Swagger / OpenAPI

### Trí tuệ nhân tạo và kiểm thử
- Google Gemini API / Vertex AI Express (Function Calling)
- Local Agent Engine dự phòng
- xUnit (.NET Unit Testing)
- Selenium WebDriver 4 + TestNG + Apache Maven (Java E2E UI Automation Testing)

## 📁 3. Cấu trúc thư mục dự án

```text
MILKYVERSE/
├── automation-tests/       # Bộ kiểm thử tự động E2E (Selenium 4 + TestNG)
│   ├── src/test/java/com/milkyverse/tests/
│   │   ├── config/         # Cấu hình URL, headless, tài khoản test
│   │   ├── base/           # BaseTest (WebDriver, Wait, Screenshot khi fail)
│   │   ├── pages/          # Page Object Model (Login, Menu, Cart, DIY, AI Barista)
│   │   └── suites/         # TestNG Suites (Auth, MenuAndCart, DiyStudio, AiBarista, CheckoutGuard)
│   ├── pom.xml
│   ├── testng.xml
│   └── README.md
├── backend/
│   ├── MilkyVerse.Api/
│   │   ├── Controllers/    # Xử lý các yêu cầu API
│   │   ├── Services/       # Xử lý nghiệp vụ & Services/AI/ (Orchestrator, GeminiService, Tools)
│   │   ├── Models/         # Các lớp mô hình dữ liệu & phân quyền RBAC
│   │   ├── DTOs/           # Đối tượng truyền dữ liệu
│   │   ├── Data/           # DbContext và khởi tạo dữ liệu
│   │   ├── Program.cs      # Cấu hình ứng dụng
│   │   └── appsettings.json
│   └── MilkyVerse.Tests/   # Bộ Unit Test (.NET xUnit — 41 test cases)
└── frontend/
    ├── public/             # Tài nguyên tĩnh (hình ảnh, logo, icon)
    ├── src/
    │   ├── app/
    │   │   ├── components/ # Các thành phần giao diện dùng chung (Navbar, Footer, Home, AI)
    │   │   ├── pages/      # Các trang giao diện (Home, Menu, DIY, Cart, Checkout, Admin...)
    │   │   ├── services/   # Kết nối API và quản lý trạng thái (ApiService, AuthService, CartService)
    │   │   ├── models/     # Khai báo kiểu dữ liệu TypeScript
    │   │   ├── utils/      # Các tiện ích (Loyalty, Addresses, Favorites, OrderStatus)
    │   │   └── app.routes.ts
    │   ├── index.html
    │   └── styles.css
    ├── angular.json
    └── package.json
```

## 🚀 4. Hướng dẫn cài đặt và chạy dự án

### Yêu cầu hệ thống

- Node.js và npm
- .NET SDK tương thích với dự án Backend
- MySQL 8.0+ nếu sử dụng MySQL
- Java 17+, Apache Maven và Google Chrome (nếu chạy Automation Test Selenium + TestNG)

### Bước 1: Khởi chạy Backend

Mở Terminal tại thư mục dự án và chạy:

```bash
cd backend/MilkyVerse.Api
dotnet restore
dotnet run --urls "http://localhost:5000"
```

Sau khi khởi chạy thành công:

- API: http://localhost:5000
- Swagger: http://localhost:5000/swagger

### Bước 2: Khởi chạy Frontend

Mở Terminal thứ hai và chạy:

```bash
cd frontend
npm install
npm run dev
```

Mở trình duyệt tại địa chỉ: http://localhost:3000

### Bước 3: Chạy kiểm thử tự động

#### 3.1. Unit Test (Backend — xUnit)

Bao gồm 41 test cases kiểm thử nghiệp vụ (`BusinessLogicTests`), quy trình đơn hàng COD/SePay & giao hàng (`CodOrderDeliveryTests`), và AI Agent / Guardrails / Tool Registry (`AIAgentTests`):

```bash
dotnet test backend/MilkyVerse.Tests
```

#### 3.2. Automation Test E2E (Frontend — Selenium 4 + TestNG)

Đảm bảo Backend (`http://localhost:5000`) và Frontend (`http://localhost:3000`) đang chạy, sau đó chạy:

```bash
cd automation-tests

# Chạy toàn bộ 5 suite (Auth, Menu & Cart, DIY Studio, AI Barista, Checkout Guard)
mvn test

# Hoặc chạy ở chế độ Headless (không mở cửa sổ Chrome)
mvn test -Dheadless=true

# Chạy với URL tùy chỉnh
mvn test -DbaseUrl=http://localhost:3000 -Dheadless=true
```

> Khi có test case thất bại, ảnh chụp màn hình tự động được lưu tại `automation-tests/target/screenshots/`. Xem thêm chi tiết tại [automation-tests/README.md](automation-tests/README.md).

## 🔐 5. Tài khoản dùng thử

Nếu cơ sở dữ liệu đã được khởi tạo dữ liệu mẫu, bạn có thể sử dụng các tài khoản sau:

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin@milkyverse.com` | `Admin@123` |
| Khách hàng | `khachhang@milkyverse.com` | `Customer@123` |

**Lưu ý:** Đây là tài khoản phục vụ phát triển và kiểm thử. Không sử dụng thông tin đăng nhập mặc định trong môi trường thực tế.

## 🏷️ 6. Mã giảm giá dùng thử

| Mã giảm giá | Ưu đãi |
|---|---|
| `MILKYNEW` | Giảm 20% cho đơn hàng đầu tiên từ 50.000đ |
| `FREESHIP` | Giảm 15.000đ phí vận chuyển cho đơn từ 99.000đ |
| `AIBARISTA` | Giảm 30.000đ cho đơn từ 120.000đ |

Các mã giảm giá cần được cấu hình và khởi tạo trong Backend để có thể sử dụng.

## 🔒 7. Bảo mật và cấu hình

- Cấu hình chuỗi kết nối cơ sở dữ liệu phù hợp với môi trường chạy.
- Lưu API Key và JWT Secret trong biến môi trường hoặc cấu hình cục bộ an toàn.
- Không tải thông tin bí mật lên GitHub.
- Chỉ sử dụng cơ chế SQLite dự phòng khi Backend đã được cấu hình để phát hiện lỗi kết nối MySQL và khởi tạo SQLite.
- Đảm bảo dữ liệu mẫu đã được khởi tạo trước khi sử dụng tài khoản và mã giảm giá dùng thử.

## 📌 8. Mục tiêu dự án

MILKYVERSE hướng đến việc xây dựng một nền tảng kinh doanh trà sữa hiện đại, kết hợp thương mại điện tử và trí tuệ nhân tạo. Dự án giúp khách hàng dễ dàng tìm kiếm, cá nhân hóa và đặt mua đồ uống, đồng thời hỗ trợ nhân viên và quản trị viên quản lý hoạt động kinh doanh hiệu quả.

## 📄 9. Giấy phép

Chỉ mang tính chất môn học Thực hành chuyên ngành Công nghệ phần mềm - Báo cáo dự án 12/2026

