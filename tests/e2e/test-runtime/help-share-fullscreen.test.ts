import {test, expect} from '@playwright/test';
import {HomePage} from '../page-objects/home-page';

test.describe('Help, Share and Fullscreen', () => {
  let homePage: HomePage;

  const vlSpec = `{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"values": [{"a":"A","b":10},{"a":"B","b":20}]},
  "mark": "bar",
  "encoding": {"x":{"field":"a","type":"nominal"},"y":{"field":"b","type":"quantitative"}}
}`;

  test.beforeEach(async ({page}) => {
    homePage = new HomePage(page);
    await homePage.goto();
    await homePage.typeInEditor(vlSpec);
    await homePage.waitForVisualizationUpdate();
  });

  test('open and close Help modal', async () => {
    await homePage.openHelpModal();
    await expect(homePage.page.locator('.help-modal')).toBeVisible();

    await homePage.page.locator('.modal .close-button').click();
    await expect(homePage.page.locator('.help-modal')).not.toBeVisible({timeout: 1000});
  });

  test('Share modal generates URL and copies', async () => {
    await homePage.openShareModal();
    const share = homePage.page.locator('.share-modal');
    await expect(share).toBeVisible();

    const fullscreenOpt = share.locator('input[name="fullscreen"]');
    const whitespaceOpt = share.locator('input[name="whitespace"]');
    await fullscreenOpt.check();
    await whitespaceOpt.check();

    await share.getByRole('button', {name: /Copy Link to Clipboard/}).click();
    await homePage.waitForStableUI();

    await homePage.page.locator('.modal .close-button').click();
  });

  test('visualization fullscreen open/close', async () => {
    const maximize = homePage.page.locator('.fullscreen-open');
    await expect(maximize).toBeVisible();
    await maximize.click();
    await homePage.waitForStableUI();

    await expect(homePage.page.locator('.fullscreen-chart')).toBeVisible();

    await homePage.page.getByRole('button', {name: 'Edit Visualization'}).click();
    await homePage.waitForStableUI();
    await expect(homePage.page.locator('.fullscreen-chart')).toHaveCount(0);
  });

  test('fullscreen hides the background editor from accessibility and keyboard focus', async ({browserName}) => {
    const page = homePage.page;
    const maximize = page.locator('.fullscreen-open');
    const editor = page.getByRole('group', {name: 'spec editors'});
    await expect(editor).toHaveCount(1);
    const ax = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    const isEditorAccessible = async () => {
      if (!ax) throw new Error('Accessibility tree inspection requires Chromium.');
      const {nodes} = await ax.send('Accessibility.getFullAXTree');
      return nodes.some((node) => !node.ignored && node.name?.value === 'spec editors');
    };
    if (ax) expect(await isEditorAccessible()).toBe(true);
    await maximize.focus();
    await maximize.click();

    const dialog = page.getByRole('dialog', {name: 'Fullscreen visualization'});
    const close = dialog.getByRole('button', {name: 'Edit Visualization'});
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('canvas, svg').first()).toBeVisible();
    await expect(dialog).toHaveJSProperty('open', true);
    await expect(page.locator('.fullscreen-chart:modal')).toHaveCount(1);
    await expect(close).toBeFocused();
    if (ax) await expect.poll(isEditorAccessible).toBe(false);

    // Neither sequential nor programmatic focus may reach the editor behind the dialog.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    expect(
      await page.evaluate(
        () => document.activeElement === document.body || !!document.activeElement?.closest('.fullscreen-chart'),
      ),
    ).toBe(true);
    await page.locator('.fullscreen-open').evaluate((button) => (button as HTMLElement).focus());
    await expect(page.locator('.fullscreen-open')).not.toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(editor).toHaveCount(1);
    if (ax) await expect.poll(isEditorAccessible).toBe(true);
    await expect(maximize).toBeFocused();
    await expect(page).not.toHaveURL(/\/view$/);

    // The fullscreen trigger is also accessible without a mouse.
    await expect(page.getByRole('button', {name: 'Fullscreen'})).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await close.click();
    await expect(dialog).toHaveCount(0);
    await expect(maximize).toBeFocused();
  });
  test('tooltips remain visible inside the fullscreen modal', async () => {
    const page = homePage.page;
    await homePage.typeInEditor(vlSpec.replace('"mark": "bar"', '"mark": {"type": "bar", "tooltip": true}'));
    await homePage.waitForVisualizationUpdate();
    await homePage.toggleSettings();
    await page.locator('.settings input[type="radio"][value="svg"]').check();
    const tooltipsEnabled = page.locator('.settings #tooltip');
    await tooltipsEnabled.check();
    await homePage.toggleSettings();

    await page.locator('.fullscreen-open').click();
    const dialog = page.getByRole('dialog', {name: 'Fullscreen visualization'});
    const bar = dialog.locator('.mark-rect path').first();
    await expect(bar).toBeVisible();
    await bar.hover();
    await expect(dialog.locator('.vg-tooltip.visible')).toContainText('A');

    await dialog.getByRole('button', {name: 'Edit Visualization'}).click();
    await expect(dialog).toHaveCount(0);
    const editorBar = page.locator('.chart-container .mark-rect path').first();
    await editorBar.hover();
    await expect(page.locator('#vg-tooltip-element.visible')).toContainText('A');
  });
});
