package com.milkyverse.tests.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;
import java.util.List;

public class AiBaristaPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By heading = By.xpath("//h1[contains(normalize-space(.), 'MILKY AI BARISTA')]");
    private final By chatInput = By.cssSelector("input[name='aiInputMessage']");
    private final By sendButton = By.xpath("//form//button[@type='submit' and .//span[contains(normalize-space(.), 'Gửi')]]");
    private final By assistantBubbles = By.cssSelector("div.bg-\\[\\#FFF9F3\\].rounded-2xl.rounded-tl-none");
    private final By loadingIndicator = By.xpath("//span[contains(., 'Milky AI Agent đang phân tích')]");

    public AiBaristaPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public AiBaristaPage open(String baseUrl) {
        driver.get(baseUrl + "/ai-barista");
        wait.until(ExpectedConditions.visibilityOfElementLocated(heading));
        wait.until(ExpectedConditions.visibilityOfElementLocated(chatInput));
        return this;
    }

    public boolean isLoaded() {
        return !driver.findElements(heading).isEmpty() && !driver.findElements(chatInput).isEmpty();
    }

    public int getAssistantMessageCount() {
        return driver.findElements(assistantBubbles).size();
    }

    public String sendMessageAndWaitForReply(String message, int maxWaitSeconds) {
        int previousCount = getAssistantMessageCount();

        WebElement input = wait.until(ExpectedConditions.elementToBeClickable(chatInput));
        input.clear();
        input.sendKeys(message);
        wait.until(ExpectedConditions.elementToBeClickable(sendButton)).click();

        WebDriverWait chatWait = new WebDriverWait(driver, Duration.ofSeconds(maxWaitSeconds));
        chatWait.until(d -> d.findElements(assistantBubbles).size() > previousCount
                && d.findElements(loadingIndicator).isEmpty());

        List<WebElement> bubbles = driver.findElements(assistantBubbles);
        return bubbles.get(bubbles.size() - 1).getText().trim();
    }
}
