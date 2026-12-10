@echo off
chcp 65001 >nul
title MilkyVerse - AI Chatbot Automation Tests (Selenium + TestNG)
echo ======================================================================
echo   [MilkyVerse] KHỞI CHẠY AUTOMATION TEST CHATBOT AI BARISTA
echo   (Kiểm thử Tư vấn món, Ngân sách, Tự phối DIY, Thêm giỏ, Widget, Bảo mật)
echo ======================================================================

set "PATH=C:\tools\apache-maven-3.9.9\bin;%PATH%"

netstat -ano | findstr ":5000" >nul
if %errorlevel% neq 0 (
    echo [THÔNG BÁO] Chưa thấy Backend chạy (:5000). Đang tự động bật Backend...
    start "MilkyVerse Backend API (:5000)" cmd /k "cd /d %~dp0..\backend\MilkyVerse.Api && dotnet run"
    timeout /t 4 /nobreak >nul
)

netstat -ano | findstr ":3000" >nul
if %errorlevel% neq 0 (
    echo [THÔNG BÁO] Chưa thấy Frontend chạy (:3000). Đang tự động bật Frontend...
    start "MilkyVerse Frontend Web (:3000)" cmd /k "cd /d %~dp0..\frontend && npm run dev"
    timeout /t 8 /nobreak >nul
)

cd /d "%~dp0selenium-testng"
call mvn test "-Dtest=MilkyVerseWebTests#test16_AiBaristaQuickPromptAndChat+test32_AiAgentDynamicSearchAndBudgetTool+test37_AiChatbotDiyRecipeAndAddToCart+test38_AiChatbotHealthAdviceAndNoCaffeine+test39_AiChatbotFloatingWidgetAndSecurityGuard"
if /I not "%~1"=="--no-pause" pause
