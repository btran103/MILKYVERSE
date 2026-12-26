package com.milkyverse.tests.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

public class DiyPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By heading = By.xpath("//h1[contains(normalize-space(.), 'DIY Drink Studio')]");
    private final By sizeLButton = By.xpath("//button[contains(normalize-space(.), 'Size L')]");
    private final By sugar30Button = By.xpath("//button[normalize-space(.)='30%']");
    private final By addToCartButton = By.xpath("//button[contains(normalize-space(.), 'Thêm vào giỏ') or contains(normalize-space(.), 'Thêm Vào Giỏ')]");

    public DiyPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public DiyPage open(String baseUrl) {
        driver.get(baseUrl + "/diy");
        wait.until(ExpectedConditions.visibilityOfElementLocated(heading));
        return this;
    }

    public boolean isLoaded() {
        return !driver.findElements(heading).isEmpty();
    }

    public void selectSizeLIfPresent() {
        var btns = driver.findElements(sizeLButton);
        if (!btns.isEmpty()) {
            wait.until(ExpectedConditions.elementToBeClickable(btns.get(0))).click();
        }
    }

    public void selectSugar30IfPresent() {
        var btns = driver.findElements(sugar30Button);
        if (!btns.isEmpty()) {
            wait.until(ExpectedConditions.elementToBeClickable(btns.get(0))).click();
        }
    }

    public void addToCart() {
        wait.until(ExpectedConditions.elementToBeClickable(addToCartButton)).click();
    }
}
