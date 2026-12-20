import {Page, Locator, expect} from '@playwright/test';
import {BasePage} from './base-page';

export class ExportModal extends BasePage {
  readonly modal: Locator;
  readonly closeButton: Locator;
  readonly formatTabs: Locator;
  readonly pngTab: Locator;
  readonly svgTab: Locator;
  readonly jsonTab: Locator;
  readonly downloadButton: Locator;
  readonly preview: Locator;
  private currentFormat: 'PNG' | 'SVG' | 'JSON' = 'PNG';

  constructor(page: Page) {
    super(page);

    this.modal = page.locator('.modal');
    this.closeButton = page.locator('.modal .close-button');
    this.formatTabs = page.locator('.modal .exports');
    this.pngTab = page.locator('.modal .export-container:has-text("PNG")');
    this.svgTab = page.locator('.modal .export-container:has-text("SVG")');
    this.jsonTab = page.locator('.modal .export-container:has-text("JSON")');
    this.downloadButton = page.locator('.modal button:has-text("Download")');
    this.preview = page.locator('.modal .exports');
  }

  async expectModalToBeOpen() {
    await expect(this.modal).toBeVisible();
  }

  async expectModalToBeClosed() {
    await expect(this.modal).not.toBeVisible();
  }

  async close() {
    await this.closeButton.click();
    await this.expectModalToBeClosed();
  }

  async selectFormat(format: 'PNG' | 'SVG' | 'JSON') {
    this.currentFormat = format;
    switch (format) {
      case 'PNG':
        await this.pngTab.click();
        break;
      case 'SVG':
        await this.svgTab.click();
        break;
      case 'JSON':
        await this.jsonTab.click();
        break;
    }
  }

  async expectPreviewToBeVisible() {
    await expect(this.formatTabs).toBeVisible();
  }

  async openSVG() {
    const popup = this.page.waitForEvent('popup');
    await this.svgTab.getByRole('button', {name: 'Open'}).click();
    return popup;
  }

  async downloadFile() {
    const containerSelector = `.modal .export-container:has-text("${this.currentFormat}")`;
    const scopedDownload = this.page.locator(`${containerSelector} button:has-text("Download")`).first();

    const download = this.page.waitForEvent('download');
    await scopedDownload.click();
    return download;
  }

  async getExportOptions(): Promise<string[]> {
    const containers = await this.formatTabs.locator('.export-container').all();
    const options = [];
    for (const container of containers) {
      const text = await container.locator('span').first().textContent();
      if (text) options.push(text.trim());
    }
    return options;
  }
}
