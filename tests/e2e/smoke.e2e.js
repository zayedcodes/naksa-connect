// Selenium smoke test (browser automation). NOT part of CI.
// Prerequisites: Chrome installed, the app running (npm start), and a member account that already exists.
//   E2E_URL=http://localhost:3000 E2E_EMAIL=member@test.com E2E_PASSWORD=password123 npm run test:e2e
const { Builder, By, until } = require('selenium-webdriver');
const assert = require('assert');

(async () => {
  const url = process.env.E2E_URL || 'http://localhost:3000';
  const driver = await new Builder().forBrowser('chrome').build();
  try {
    await driver.get(url);
    assert.strictEqual(await driver.getTitle(), 'NAKSA Connect');

    // Wrong password shows an error and stays on the login page.
    await driver.findElement(By.id('email')).sendKeys('nobody@test.com');
    await driver.findElement(By.id('password')).sendKeys('wrongpassword');
    await driver.findElement(By.id('loginBtn')).click();
    await driver.wait(until.elementTextContains(driver.findElement(By.id('msg')), 'invalid'), 5000);

    // Correct login reveals the dashboard.
    await driver.findElement(By.id('email')).clear();
    await driver.findElement(By.id('password')).clear();
    await driver.findElement(By.id('email')).sendKeys(process.env.E2E_EMAIL);
    await driver.findElement(By.id('password')).sendKeys(process.env.E2E_PASSWORD);
    await driver.findElement(By.id('loginBtn')).click();
    await driver.wait(until.elementIsVisible(driver.findElement(By.id('app'))), 5000);
    console.log('E2E OK');
  } finally { await driver.quit(); }
})().catch((e) => { console.error('E2E FAILED:', e.message); process.exit(1); });
