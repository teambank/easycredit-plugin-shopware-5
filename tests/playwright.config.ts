import { defineConfig, devices, PlaywrightTestConfig } from "@playwright/test";
import * as path from "path";
import { seconds } from "./utils";

const reportDir = path.resolve(__dirname, "..", "playwright-report");

let config: PlaywrightTestConfig = {
  outputDir: path.resolve(__dirname, "..", "test-results", process.env.VERSION ?? "local"),
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost",
    trace: "retain-on-failure",
    locale: "de-DE",
  },
  retries: process.env.CI ? 2 : 0,
  timeout: seconds(60),
  expect: {
    timeout: 10 * 1000,
  },
  projects: [
    // no backend spec exists for Shopware 5; the former backend-auth project
    // (testMatch *.setup.ts) picked up global.setup.ts as a test file
    {
      name: "checkout",
      use: { ...devices["Desktop Chrome"] },
      testMatch: "checkout.spec.ts",
    },
    {
      name: "frontend",
      use: { ...devices["Desktop Chrome"] },
      testMatch: "frontend.spec.ts",
    },
  ],
  reporter: [
    ["list", { printSteps: true }],
    ["html", { outputFolder: reportDir, open: "never" }],
  ],
  globalSetup: require.resolve("./global.setup"),
};

// In CI the PHP server is started by the workflow (BASE_URL is set), so that
// Playwright does not have to stop a server running as root via sudo.
if (!process.env.BASE_URL) {
  config = {
    ...config,
    ...{
      webServer: {
        command:
          "cd /opt/shopware; PHP_CLI_SERVER_WORKERS=8 sudo php -q -S 0.0.0.0:80 -t . router.php",
        url: "http://localhost/",
        reuseExistingServer: !process.env.CI,
        stdout: "ignore",
        stderr: "pipe",
        timeout: 10 * 1000,
      },
    },
  };
}

export default defineConfig(config);
