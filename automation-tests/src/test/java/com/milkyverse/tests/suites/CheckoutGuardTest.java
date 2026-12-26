package com.milkyverse.tests.suites;

import com.milkyverse.tests.base.BaseTest;
import com.milkyverse.tests.config.TestConfig;
import com.milkyverse.tests.pages.CartPage;
import com.milkyverse.tests.pages.LoginPage;
import com.milkyverse.tests.pages.MenuPage;
import org.openqa.selenium.By;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.testng.Assert;
import org.testng.annotations.Test;

public class CheckoutGuardTest extends BaseTest {

    @Test(priority = 1, description = "Verify guest navigating to /checkout is redirected to /auth/login")
    public void testUnauthenticatedCheckoutRedirectsToLogin() {
        driver.get(baseUrl + "/");
        clearBrowserStorage();
        driver.get(baseUrl + "/checkout");

        wait.until(ExpectedConditions.urlContains("/auth/login"));
        Assert.assertTrue(driver.getCurrentUrl().contains("/auth/login"),
                "Unauthenticated user should be redirected to /auth/login");
    }

    @Test(priority = 2, description = "Verify logged-in customer with item in cart can reach /checkout form")
    public void testAuthenticatedCustomerReachesCheckout() {
        LoginPage loginPage = new LoginPage(driver, wait).open(baseUrl);
        loginPage.login(TestConfig.getCustomerEmail(), TestConfig.getCustomerPassword());
        wait.until(ExpectedConditions.not(ExpectedConditions.urlContains("/auth/login")));

        MenuPage menuPage = new MenuPage(driver, wait).open(baseUrl);
        menuPage.quickAddFirstProduct();

        CartPage cartPage = new CartPage(driver, wait).open(baseUrl);
        cartPage.proceedToCheckout();

        wait.until(ExpectedConditions.urlContains("/checkout"));
        var heading = wait.until(ExpectedConditions.visibilityOfElementLocated(
                By.xpath("//h1[contains(normalize-space(.), 'Xác Nhận')]")));
        Assert.assertTrue(heading.isDisplayed(), "Checkout page heading should be visible");
    }
}
