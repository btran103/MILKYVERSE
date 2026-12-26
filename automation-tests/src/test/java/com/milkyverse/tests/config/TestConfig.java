package com.milkyverse.tests.config;

public final class TestConfig {

    private TestConfig() {
    }

    public static String getBaseUrl() {
        String prop = System.getProperty("baseUrl");
        if (prop != null && !prop.isBlank()) {
            return stripTrailingSlash(prop.trim());
        }
        String env = System.getenv("MILKYVERSE_BASE_URL");
        if (env != null && !env.isBlank()) {
            return stripTrailingSlash(env.trim());
        }
        return "http://localhost:3000";
    }

    public static boolean isHeadless() {
        String prop = System.getProperty("headless");
        if (prop != null && !prop.isBlank()) {
            return Boolean.parseBoolean(prop.trim());
        }
        String env = System.getenv("MILKYVERSE_HEADLESS");
        if (env != null && !env.isBlank()) {
            return Boolean.parseBoolean(env.trim());
        }
        return false;
    }

    public static int getTimeoutSeconds() {
        String prop = System.getProperty("timeoutSeconds");
        if (prop != null && !prop.isBlank()) {
            try {
                return Integer.parseInt(prop.trim());
            } catch (NumberFormatException ignored) {
            }
        }
        return 15;
    }

    public static String getCustomerEmail() {
        return getOrDefault("customerEmail", "MILKYVERSE_CUSTOMER_EMAIL", "khachhang@milkyverse.com");
    }

    public static String getCustomerPassword() {
        return getOrDefault("customerPassword", "MILKYVERSE_CUSTOMER_PASSWORD", "Customer@123");
    }

    public static String getAdminEmail() {
        return getOrDefault("adminEmail", "MILKYVERSE_ADMIN_EMAIL", "admin@milkyverse.com");
    }

    public static String getAdminPassword() {
        return getOrDefault("adminPassword", "MILKYVERSE_ADMIN_PASSWORD", "Admin@123");
    }

    private static String getOrDefault(String sysProp, String envVar, String defaultVal) {
        String val = System.getProperty(sysProp);
        if (val != null && !val.isBlank()) return val.trim();
        val = System.getenv(envVar);
        if (val != null && !val.isBlank()) return val.trim();
        return defaultVal;
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
