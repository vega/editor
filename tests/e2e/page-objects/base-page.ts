import {Page} from '@playwright/test';

export class BasePage {
  public page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto('/');
    await this.waitForPageLoad();
  }

  async waitForPageLoad() {
    // Wait for the main app container to be visible
    await this.page.waitForSelector('.app-container', {state: 'visible'});

    // Monaco is available before the spec editor has mounted.
    await this.page.waitForFunction(() => (window as any).monaco?.editor.getEditors().length > 0);
  }

  // Common utility methods
  async clickButton(text: string) {
    await this.page.click(`text="${text}"`);
  }

  async pressKey(key: string) {
    await this.page.keyboard.press(key);
  }

  async pressKeys(keys: string[]) {
    for (const key of keys) {
      await this.page.keyboard.press(key);
    }
  }

  async screenshot(name: string) {
    await this.page.screenshot({path: `test-results/${name}.png`, fullPage: true});
  }
}
