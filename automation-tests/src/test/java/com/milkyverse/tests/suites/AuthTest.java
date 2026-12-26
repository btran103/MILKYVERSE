package com.milkyverse.tests.suites;

import com.milkyverse.tests.base.BaseTest;
import com.milkyverse.tests.config.TestConfig;
import com.milkyverse.tests.pages.LoginPage;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.testng.Assert;
import org.testng.annotations.Test;

public class AuthTest extends BaseTest {

    @Test(priority = 1, description = "Verify Home page loads cleanly")
    public void testHomePageLoads() {
        driver.get(baseUrl + "/");
        wait.until(d -> d.getTitle() != null && !d.getTitle().isBlank());
        Assert.assertTrue(driver.getCurrentUrl().startsWith(baseUrl),
                "Home page URL should match baseUrl");
    }

    @Test(priority = 2, description = "Verify invalid credentials show an error banner on Login page")
    public void testLoginWithInvalidCredentialsShowsError() {
        LoginPage loginPage = new LoginPage(driver, wait).open(baseUrl);
        Assert.assertTrue(loginPage.isLoaded(), "Login page should be loaded");

        loginPage.login("nonexistent_user@milkyverse.com", "WrongPassword@999");

        String errorText = loginPage.waitForErrorMessage();
        Assert.assertFalse(errorText.isBlank(), "Error banner should display a message for invalid login");
    }

    @Test(priority = 3, description = "Verify Customer login succeeds and redirects away from /auth/login")
    public void testCustomerLoginSuccess() {
        LoginPage loginPage = new LoginPage(driver, wait).open(baseUrl);
        loginPage.login(TestConfig.getCustomerEmail(), TestConfig.getCustomerPassword());

        wait.until(ExpectedConditions.not(ExpectedConditions.urlContains("/auth/login")));
        Assert.assertFalse(driver.getCurrentUrl().contains("/auth/login"),
                "Customer should be redirected away from login page after successful login");
    }

    @Test(priority = 4, description = "Verify Admin login succeeds and redirects to /admin")
    public void testAdminLoginRedirectsToAdminPortal() {
        LoginPage loginPage = new LoginPage(driver, wait).open(baseUrl);
        loginPage.login(TestConfig.getAdminEmail(), TestConfig.getAdminPassword());

        wait.until(ExpectedConditions.urlContains("/admin"));
        Assert.assertTrue(driver.getCurrentUrl().contains("/admin"),
                "Admin should be redirected to /admin portal");
    }
}
