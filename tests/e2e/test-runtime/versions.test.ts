import {test, expect} from '@playwright/test';
import {HomePage} from '../page-objects/home-page';

const spec = (major: number) => `{
  "$schema": "https://vega.github.io/schema/vega-lite/v${major}.json",
  "data": {"values": [{"c": "A", "v": 1}, {"c": "B", "v": 2}]},
  "mark": "bar",
  "encoding": {"x": {"field": "c", "type": "nominal"}, "y": {"field": "v", "type": "quantitative"}}
}`;

test.describe('Vega-Lite versions', () => {
  // 4.17.0 is self-contained, 5.1.1 also imports vega-util, and later releases import only Vega.
  for (const version of ['4.17.0', '5.1.1', '5.23.0', '6.4.0']) {
    test(`compile with ${version}`, async ({page}) => {
      const homePage = new HomePage(page);
      await homePage.goto();
      await homePage.typeInEditor(spec(Number(version[0])));
      await homePage.toggleSettings();

      const picker = page.getByRole('combobox', {name: 'Vega-Lite version'});
      await picker.fill(version);
      await page.getByRole('option', {name: version, exact: true}).click();

      await expect(page.locator('.versions')).toContainText(`Vega-Lite ${version}`);
      await expect(page.locator('.chart-container .mark-rect path')).toHaveCount(2);
      await expect(page.locator('#error-indicator')).toHaveCount(0);
      expect(await page.evaluate(() => (window as any).VEGA_DEBUG.vegaLite.version)).toBe(version);
    });
  }
});
