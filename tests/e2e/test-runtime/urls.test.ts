import {test, expect} from '@playwright/test';
import {HomePage} from '../page-objects/home-page';
import {ExamplesModal} from '../page-objects/examples-modal';

test.describe('URL behavior', () => {
  let homePage: HomePage;
  let examplesModal: ExamplesModal;

  const vlSpec = `{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"values": [{"a":"A","b":10},{"a":"B","b":20}]},
  "mark": "bar",
  "encoding": {"x":{"field":"a","type":"nominal"},"y":{"field":"b","type":"quantitative"}}
}`;

  test.beforeEach(async ({page}) => {
    homePage = new HomePage(page);
    examplesModal = new ExamplesModal(page);
    await homePage.goto();
  });

  test('URL updates to /examples/:mode/:name when an example is selected', async ({page}) => {
    await homePage.openExamples();
    await examplesModal.expectModalToBeOpen();

    const titles = await examplesModal.getExampleTitles();
    expect(titles.length).toBeGreaterThan(0);

    await examplesModal.loadExampleByName(titles[0]);

    await expect(page).toHaveURL(/#\/examples\/(vega|vega-lite)\//);
  });

  test('URL becomes /edited after user edits the spec', async ({page}) => {
    // Seed with a valid spec, then edit it
    await homePage.typeInEditor(vlSpec);
    const current = await homePage.getEditorContent();
    await homePage.typeInEditor(current.replace('"bar"', '"line"'));

    await expect(page).toHaveURL(/#\/edited$/);
  });

  test('switching mode navigates to /custom/vega and /custom/vega-lite', async ({page}) => {
    await homePage.switchMode('Vega');
    await expect(page).toHaveURL(/#\/custom\/vega$/);

    await homePage.switchMode('Vega-Lite');
    await expect(page).toHaveURL(/#\/custom\/vega-lite$/);
  });

  test('fullscreen appends /view to the root route and removes it on exit', async ({page}) => {
    await page.locator('.fullscreen-open').click();

    await expect(page).toHaveURL(/#\/view$/);

    await page.getByRole('button', {name: 'Edit Visualization'}).click();

    await expect(page).toHaveURL(/#\/$/);
  });

  test('fullscreen appends /view to the edited route and removes it on exit', async ({page}) => {
    await homePage.typeInEditor(vlSpec);

    await page.locator('.fullscreen-open').click();

    await expect(page).toHaveURL(/#\/edited\/view$/);

    await page.getByRole('button', {name: 'Edit Visualization'}).click();

    await expect(page).toHaveURL(/#\/edited$/);
  });
});
