package com.milkyverse.tests.suites;

import com.milkyverse.tests.base.BaseTest;
import com.milkyverse.tests.pages.CartPage;
import com.milkyverse.tests.pages.DiyPage;
import org.testng.Assert;
import org.testng.annotations.Test;

public class DiyStudioTest extends BaseTest {

    @Test(priority = 1, description = "Verify DIY Drink Studio loads, customizes a drink, and adds it to Cart")
    public void testCustomizeDiyDrinkAndAddToCart() {
        DiyPage diyPage = new DiyPage(driver, wait).open(baseUrl);
        Assert.assertTrue(diyPage.isLoaded(), "DIY Drink Studio page should load");

        diyPage.selectSizeLIfPresent();
        diyPage.selectSugar30IfPresent();
        diyPage.addToCart();

        CartPage cartPage = new CartPage(driver, wait).open(baseUrl);
        Assert.assertFalse(cartPage.isEmpty(), "Cart should contain the customized DIY drink");
        Assert.assertTrue(cartPage.getItemCount() >= 1, "Cart should have at least 1 DIY item");
    }
}
