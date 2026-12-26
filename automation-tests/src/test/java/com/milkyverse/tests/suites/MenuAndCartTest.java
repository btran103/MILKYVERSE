package com.milkyverse.tests.suites;

import com.milkyverse.tests.base.BaseTest;
import com.milkyverse.tests.pages.CartPage;
import com.milkyverse.tests.pages.MenuPage;
import org.testng.Assert;
import org.testng.annotations.Test;

public class MenuAndCartTest extends BaseTest {

    @Test(priority = 1, description = "Verify Menu page loads active products")
    public void testMenuLoadsProducts() {
        MenuPage menuPage = new MenuPage(driver, wait).open(baseUrl);
        Assert.assertTrue(menuPage.getDisplayedProductCount() > 0,
                "Menu page should display at least one product card");
    }

    @Test(priority = 2, description = "Verify searching on Menu filters products properly")
    public void testMenuSearchAndSort() {
        MenuPage menuPage = new MenuPage(driver, wait).open(baseUrl);
        menuPage.search("trà sữa");
        Assert.assertTrue(menuPage.getDisplayedProductCount() > 0,
                "Search for 'trà sữa' should return matching products");

        menuPage.selectSortBy("price_asc");
        Assert.assertTrue(menuPage.getDisplayedProductCount() > 0,
                "Sorted product list should remain non-empty");
    }

    @Test(priority = 3, description = "Verify quick-adding a drink from Menu updates Cart and clearing Cart works")
    public void testQuickAddToCartAndClearCart() {
        MenuPage menuPage = new MenuPage(driver, wait).open(baseUrl);
        menuPage.quickAddFirstProduct();

        CartPage cartPage = new CartPage(driver, wait).open(baseUrl);
        Assert.assertFalse(cartPage.isEmpty(), "Cart should not be empty after adding a drink");
        Assert.assertTrue(cartPage.getItemCount() >= 1, "Cart should contain at least 1 item");

        cartPage.clearCart();
        Assert.assertTrue(cartPage.isEmpty(), "Cart should be empty after clicking Clear Cart");
    }
}
