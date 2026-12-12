import { once } from 'node:events';
import { resolve } from 'node:path';
import express from 'express';
import { expect, test } from '@playwright/test';

test('portfolio demo keeps tickets local, restores them on refresh, and resets cleanly', async ({ page, context }) => {
  const server = express().use(express.static(resolve('dist-demo'))).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a local HTTP server');
    const url = 'http://127.0.0.1:' + address.port;
    const network: string[] = [];
    page.on('request', request => {
      if (request.url().includes('/api/') || !request.url().startsWith(url)) network.push(request.url());
    });
    await page.goto(url);
    await expect(page.getByText('Interactive demo')).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(6);
    if (process.env.CAPTURE_SEATLINE) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: 'docs/screenshots/demo.jpg', fullPage: true, quality: 90 });
    }
    await page.getByRole('button', { name: 'Book Neon Nights Live' }).click();
    await page.getByRole('button', { name: 'Increase tickets' }).click();
    await page.getByRole('button', { name: 'Confirm booking' }).click();
    await expect(page.getByText('40 seats left')).toBeVisible();
    await page.getByRole('link', { name: 'My bookings' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'View ticket' }).click();
    const dialog = page.getByRole('dialog', { name: 'Your ticket' });
    await expect(dialog.getByRole('img')).toBeVisible();
    await expect(dialog.getByText('₹1,598')).toBeVisible();
    const reference = await dialog.locator('code').innerText();
    if (process.env.CAPTURE_SEATLINE) {
      await dialog.screenshot({ path: 'docs/screenshots/ticket.png' });
      const download = page.waitForEvent('download');
      await dialog.getByRole('button', { name: 'Download PDF' }).click();
      await (await download).saveAs(process.env.CAPTURE_SEATLINE);
    }
    await page.setViewportSize({ width: 360, height: 780 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Manage events' }).click();
    await page.getByRole('button', { name: 'Verify ticket' }).click();
    await page.getByLabel('Ticket reference').fill(reference);
    await page.getByRole('button', { name: 'Check ticket' }).click();
    await expect(page.getByText('Valid ticket')).toBeVisible();
    await page.keyboard.press('Escape');
    const other = await context.newPage();
    await other.goto(url + '/#bookings');
    await expect(other.getByText('No bookings yet')).toBeVisible();
    await other.close();
    page.once('dialog', alert => alert.accept());
    await page.getByRole('button', { name: 'Reset demo' }).click();
    await expect(page.getByText('42 seats left')).toBeVisible();
    expect(network).toEqual([]);
  } finally {
    server.close();
  }
});
