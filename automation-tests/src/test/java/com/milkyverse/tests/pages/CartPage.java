package com.milkyverse.tests.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.util.List;

public class CartPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By emptyHeading = By.xpath("//h2[contains(normalize-space(.), 'Giỏ hàng của bạn đang trống')]");
    private final By cartHeading = By.xpath("//h1[contains(normalize-space(.), 'Giỏ Hàng Của Bạn')]");
    private final By cartItemCards = By.cssSelector("div.lg\\:col-span-8 > div.bg-white.rounded-3xl");
    private final By clearCartBtn = By.xpath("//button[contains(normalize-space(.), 'Xóa toàn bộ giỏ hàng')]");
    private final By promoInput = By.cssSelector("input[name='promoCode']");
    private final By applyPromoBtn = By.xpath("//button[@type='submit' and contains(normalize-space(.), 'Áp dụng')]");
    private final By proceedCheckoutBtn = By.xpath("//button[contains(normalize-space(.), 'Tiến Hành Đặt Hàng')]");
    private final By removeItemBtns = By.cssSelector("button[title='Xóa món']");

    public CartPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public CartPage open(String baseUrl) {
        driver.get(baseUrl + "/cart");
        wait.until(d -> !d.findElements(cartHeading).isEmpty() || !d.findElements(emptyHeading).isEmpty());
        return this;
    }

    public boolean isEmpty() {
        return !driver.findElements(emptyHeading).isEmpty();
    }

    public int getItemCount() {
        return driver.findElements(cartItemCards).size();
    }

    public void applyPromoCode(String code) {
        WebElement input = wait.until(ExpectedConditions.visibilityOfElementLocated(promoInput));
        input.clear();
        input.sendKeys(code);
        wait.until(ExpectedConditions.elementToBeClickable(applyPromoBtn)).click();
    }

    public void removeFirstItem() {
        List<WebElement> btns = wait.until(ExpectedConditions.presenceOfAllElementsLocatedBy(removeItemBtns));
        if (!btns.isEmpty()) {
            wait.until(ExpectedConditions.elementToBeClickable(btns.get(0))).click();
        }
    }

    public void clearCart() {
        wait.until(ExpectedConditions.elementToBeClickable(clearCartBtn)).click();
        wait.until(ExpectedConditions.visibilityOfElementLocated(emptyHeading));
    }

    public void proceedToCheckout() {
        wait.until(ExpectedConditions.elementToBeClickable(proceedCheckoutBtn)).click();
    }
}
