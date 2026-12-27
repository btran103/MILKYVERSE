package com.milkyverse.tests.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.Select;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.util.List;

public class MenuPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By heading = By.xpath("//h1[contains(normalize-space(.), 'Trà Sữa')]");
    private final By searchInput = By.cssSelector("input[name='searchQuery']");
    private final By searchSubmitBtn = By.cssSelector("form button[type='submit']");
    private final By productCards = By.cssSelector("div.group.bg-white.rounded-3xl");
    private final By detailLinks = By.xpath("//a[normalize-space(.)='Chi tiết']");
    private final By addToCartOnDetailBtn = By.xpath("//button[contains(normalize-space(.), 'Thêm Vào Giỏ Hàng')]");
    private final By emptyState = By.xpath("//h3[contains(normalize-space(.), 'Không tìm thấy món nào phù hợp')]");
    private final By priceSelect = By.xpath("//span[contains(., 'Mức giá')]/following-sibling::select");
    private final By sortSelect = By.xpath("//span[contains(., 'Sắp xếp')]/following-sibling::select");

    public MenuPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public MenuPage open(String baseUrl) {
        driver.get(baseUrl + "/menu");
        wait.until(ExpectedConditions.visibilityOfElementLocated(heading));
        waitForProductsLoaded();
        return this;
    }

    public void waitForProductsLoaded() {
        wait.until(d -> !d.findElements(productCards).isEmpty() || !d.findElements(emptyState).isEmpty());
    }

    public int getDisplayedProductCount() {
        return driver.findElements(productCards).size();
    }

    public void search(String keyword) {
        WebElement input = wait.until(ExpectedConditions.visibilityOfElementLocated(searchInput));
        input.clear();
        input.sendKeys(keyword);
        driver.findElement(searchSubmitBtn).click();
        waitForProductsLoaded();
    }

    public void selectPriceRange(String value) {
        Select select = new Select(wait.until(ExpectedConditions.visibilityOfElementLocated(priceSelect)));
        select.selectByValue(value);
        waitForProductsLoaded();
    }

    public void selectSortBy(String value) {
        Select select = new Select(wait.until(ExpectedConditions.visibilityOfElementLocated(sortSelect)));
        select.selectByValue(value);
        waitForProductsLoaded();
    }

    public void quickAddFirstProduct() {
        List<WebElement> links = wait.until(ExpectedConditions.presenceOfAllElementsLocatedBy(detailLinks));
        if (links.isEmpty()) {
            throw new IllegalStateException("No product detail links found on Menu page.");
        }
        wait.until(ExpectedConditions.elementToBeClickable(links.get(0))).click();
        wait.until(ExpectedConditions.elementToBeClickable(addToCartOnDetailBtn)).click();
    }

    public boolean isEmptyStateVisible() {
        return !driver.findElements(emptyState).isEmpty();
    }
}
