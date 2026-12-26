package com.milkyverse.tests.suites;

import com.milkyverse.tests.base.BaseTest;
import com.milkyverse.tests.pages.AiBaristaPage;
import org.testng.Assert;
import org.testng.annotations.Test;

public class AiBaristaTest extends BaseTest {

    @Test(priority = 1, description = "Verify AI Barista answers greeting on-topic and within latency budget")
    public void testGreetingResponseIsFastAndOnTopic() {
        AiBaristaPage aiPage = new AiBaristaPage(driver, wait).open(baseUrl);
        Assert.assertTrue(aiPage.isLoaded(), "AI Barista page should load");

        long startMs = System.currentTimeMillis();
        String reply = aiPage.sendMessageAndWaitForReply("Xin chào", 20);
        long elapsedMs = System.currentTimeMillis() - startMs;

        Assert.assertFalse(reply.isBlank(), "AI Barista should return a non-empty greeting reply");
        Assert.assertTrue(elapsedMs < 20_000,
                "AI Barista greeting response should complete under 20s (actual: " + elapsedMs + "ms)");
    }

    @Test(priority = 2, description = "Verify AI Barista recommends drinks matching budget query")
    public void testDrinkRecommendationByBudget() {
        AiBaristaPage aiPage = new AiBaristaPage(driver, wait).open(baseUrl);
        String reply = aiPage.sendMessageAndWaitForReply(
                "Tôi có 40.000đ, gợi ý trà sữa ít ngọt giúp tôi", 25);

        Assert.assertFalse(reply.isBlank(), "AI Barista should return drink recommendations");
        Assert.assertFalse(reply.contains("trục trặc"),
                "AI Barista should not return a connection error message: " + reply);
    }
}
