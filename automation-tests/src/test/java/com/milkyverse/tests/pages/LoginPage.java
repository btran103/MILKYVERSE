package com.milkyverse.tests.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

public class LoginPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By emailInput = By.id("login-email");
    private final By passwordInput = By.id("login-password");
    private final By submitButton = By.cssSelector("form button[type='submit']");
    private final By errorBanner = By.cssSelector("div.bg-red-50");
    private final By heading = By.xpath("//h1[contains(normalize-space(.), 'Đăng Nhập MilkyVerse')]");

    public LoginPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public LoginPage open(String baseUrl) {
        driver.get(baseUrl + "/auth/login");
        wait.until(ExpectedConditions.visibilityOfElementLocated(emailInput));
        return this;
    }

    public boolean isLoaded() {
        return !driver.findElements(heading).isEmpty() && !driver.findElements(emailInput).isEmpty();
    }

    public void login(String email, String password) {
        var emailEl = wait.until(ExpectedConditions.visibilityOfElementLocated(emailInput));
        emailEl.clear();
        emailEl.sendKeys(email);

        var passEl = wait.until(ExpectedConditions.visibilityOfElementLocated(passwordInput));
        passEl.clear();
        passEl.sendKeys(password);

        wait.until(ExpectedConditions.elementToBeClickable(submitButton)).click();
    }

    public String waitForErrorMessage() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(errorBanner)).getText().trim();
    }
}
