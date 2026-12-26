import {Page, Locator, expect} from '@playwright/test';
import {BasePage} from './base-page';

export class HomePage extends BasePage {
  // Main layout selectors
  readonly appContainer: Locator;
  readonly mainPanel: Locator;
  readonly splitPane: Locator;
  readonly inputPanel: Locator;
  readonly vizPane: Locator;
  readonly sidebar: Locator;

  // Header elements
  readonly header: Locator;
  readonly modeSwitcher: Locator;
  readonly examplesButton: Locator;
  readonly gistButton: Locator;
  readonly settingsButton: Locator;
  readonly exportButton: Locator;
  readonly shareButton: Locator;
  readonly helpButton: Locator;
  readonly commandsButton: Locator;

  // Editor elements
  readonly specEditor: Locator;
  readonly configEditor: Locator;
  readonly specEditorHeader: Locator;
  readonly compiledSpecDisplay: Locator;

  // Visualization elements
  readonly visualization: Locator;
  readonly errorPane: Locator;
  readonly debugPane: Locator;

  constructor(page: Page) {
    super(page);

    // Main layout
    this.appContainer = page.locator('.app-container');
    this.mainPanel = page.locator('.main-panel');
    this.splitPane = page.locator('.main-pane');
    this.inputPanel = page.locator('[role="group"][aria-label="spec editors"]');
    this.vizPane = page.locator('.main-panel').locator('.SplitPane').locator('.Pane2');
    this.sidebar = page.locator('.settings');

    // Header
    this.header = page.locator('.app-header');
    this.modeSwitcher = page.locator('.mode-switcher-wrapper');
    this.examplesButton = page.locator('.header-button:has-text("Examples")');
    this.gistButton = page.locator('.header-button:has-text("Gist")');
    this.settingsButton = page.locator('.header-button:has-text("Settings")');
    this.exportButton = page.locator('.header-button:has-text("Export")');
    this.shareButton = page.locator('.header-button:has-text("Share")');
    this.helpButton = page.locator('.header-button:has-text("Help")');
    this.commandsButton = page.locator('.header-button:has-text("Commands")');

    // Editor
    this.specEditor = page.locator('.monaco-editor').first();
    this.configEditor = page.locator('.monaco-editor').nth(1);
    this.specEditorHeader = page.locator('.spec-editor-header');
    this.compiledSpecDisplay = page.locator('.compiled-spec-display');

    // Visualization
    this.visualization = page
      .locator('.chart-container #vis, .chart-container .vega-embed, .chart-container canvas, .chart-container svg')
      .first();
    this.errorPane = page.locator('.error-pane');
    this.debugPane = page.locator('.debug-pane');
  }

  async expectPageToBeLoaded() {
    await expect(this.appContainer).toBeVisible();
    await expect(this.header).toBeVisible();
    await expect(this.mainPanel).toBeVisible();
  }

  async switchMode(mode: 'Vega' | 'Vega-Lite') {
    await this.modeSwitcher.click();
    await this.page.click(`text="${mode}"`);
    await expect(this.modeSwitcher.locator('.mode-switcher__single-value')).toHaveText(mode);
    // The custom route replaces the previous spec after the mode label changes.
    const schema = mode === 'Vega' ? /schema\/vega\/v/ : /schema\/vega-lite\/v/;
    await expect(async () => {
      expect(JSON.parse(await this.getEditorContent())).toEqual({$schema: expect.stringMatching(schema)});
    }).toPass({timeout: 5000});
  }

  async getCurrentMode(): Promise<string> {
    const modeElement = this.modeSwitcher.locator('.mode-switcher__single-value');
    return await modeElement.textContent();
  }

  async openExamples() {
    await this.examplesButton.click();
    await this.page.waitForSelector('.modal', {state: 'visible'});
  }

  async openGistModal() {
    await this.gistButton.click();
    await this.page.waitForSelector('.modal', {state: 'visible'});
  }

  async openExportModal() {
    await this.exportButton.click();
    await this.page.waitForSelector('.modal', {state: 'visible'});
  }

  async openShareModal() {
    await this.shareButton.click();
    await this.page.waitForSelector('.share-modal', {state: 'visible'});
  }

  async openHelpModal() {
    await this.helpButton.click();
    await this.page.waitForSelector('.help-modal', {state: 'visible'});
  }

  async toggleSettings() {
    const wasOpen = await this.isSettingsOpen();
    await this.settingsButton.click();
    await expect(this.sidebar).toBeVisible({visible: !wasOpen});
  }

  async isSettingsOpen(): Promise<boolean> {
    return await this.sidebar.isVisible();
  }

  async openCommands() {
    await this.commandsButton.click();
    await this.page.waitForSelector('.quick-input-widget', {state: 'visible', timeout: 5000});
  }

  async typeInEditor(text: string) {
    await this.page.evaluate((content) => (window as any).monaco.editor.getModels()[0].setValue(content), text);
    // Wait for the debounced edit to reach application state, including invalid specs.
    await this.page.waitForFunction(
      (content) => JSON.parse(localStorage.getItem('state') ?? '{}').editorString === content,
      text,
    );
  }

  async getEditorContent(): Promise<string> {
    return await this.page.evaluate(() => {
      const editor = (window as any).monaco?.editor?.getModels()?.[0];
      return editor?.getValue() || '';
    });
  }

  async expectVisualizationToBeVisible() {
    await expect(this.visualization).toBeVisible({timeout: 10000});
  }

  async expectVisualizationToHaveContent() {
    await expect(this.page.locator('.chart-container .marks').first()).toBeVisible({timeout: 10000});
  }

  async expectErrorToBeShown() {
    await expect(this.page.locator('#error-indicator')).toBeVisible();
    await this.page.locator('.tabs-nav .logs-text').click();
    await expect(this.errorPane).toBeVisible();
  }

  async expectNoErrors() {
    await expect(this.page.locator('.pane-header .error, .error-pane .error')).toHaveCount(0);
  }

  async postMessage(data: {spec: string; mode: 'vega' | 'vega-lite'}) {
    await this.page.evaluate((messageData) => {
      window.postMessage(messageData, '*');
    }, data);
    await expect.poll(() => this.getEditorContent()).toBe(data.spec);
  }
}
