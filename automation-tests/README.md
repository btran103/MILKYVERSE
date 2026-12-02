# MilkyVerse - Automation Test Suite

Bộ kiểm thử tự động chính thức cho nền tảng Thương Mại Điện Tử MilkyVerse:
1. **Selenium Java + TestNG (`36` E2E Test Cases)**: E2E Web UI Testing trên Chrome (Trang chủ, Menu 213 món, DIY Studio, AI Barista Agent, Quy trình COD đa vai trò & Shipper, Giao thất bại, Thanh toán MoMo 2 phút, POS/KDS/Kho FEFO/Admin).
2. **Postman / Newman (`23` API Integration Requests)**: Kiểm thử tích hợp Backend REST API đầy đủ cho Auth, Catalog, DIY, AI Barista Agent + Security, Luồng COD & Shipper + Chống trùng thanh toán, và Phiên MoMo 2 phút.

---

## 1. Selenium Java + TestNG (UI Automation Testing)
- **Thư mục:** `selenium-testng/`
- **Công nghệ:** Java 25, Selenium WebDriver 4.28.0, TestNG 7.10.2, WebDriverManager, Apache Maven 3.9.9.

### Cách chạy:
- **Cách 1 (Nhanh nhất):** Click đúp file `run-selenium-tests.bat` (tự động khởi động Backend `:5000` và Frontend `:3000` nếu chưa chạy).
- **Cách 2 (Terminal - chạy giao diện Chrome trực quan):**
  ```powershell
  cd automation-tests\selenium-testng
  mvn clean test
  ```
- **Cách 3 (Chạy Headless không mở cửa sổ):**
  ```powershell
  cd automation-tests\selenium-testng
  mvn test -Dheadless=true
  ```

---

## 2. Postman / Newman (API Automation Testing)
- **Thư mục:** `postman/`
- **Tập tin:**
  - `MilkyVerse_API.postman_collection.json`
  - `MilkyVerse_Local.postman_environment.json`

### Cách chạy:
- **Cách 1:** Click đúp file `run-postman-api.bat` (yêu cầu Backend đang chạy tại `http://localhost:5000`).
- **Cách 2:** Mở app Postman Desktop → Import 2 file trong `postman/` → Chọn environment `MilkyVerse Local Environment` → Run Collection.
