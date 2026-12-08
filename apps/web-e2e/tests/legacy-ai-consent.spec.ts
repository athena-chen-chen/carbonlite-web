import { expect, test } from '@playwright/test';
import {
  AI_STATUS_NOT_CONFIGURED,
  createCarbonLiteApiState,
  installCarbonLiteApiMock,
} from '../support/mock-api';
import {
  authenticateTestUser,
  monitorCriticalFailures,
} from '../support/smoke-test';

test('@smoke legacy organization turns AI on once, then uploads and extracts directly', async ({ page }) => {
  const api = createCarbonLiteApiState();
  api.aiStatus = { ...AI_STATUS_NOT_CONFIGURED, basis: null, legacyConsentAvailable: true };
  const failures = monitorCriticalFailures(page);
  await authenticateTestUser(page);
  await installCarbonLiteApiMock(page, api);

  await page.goto('/upload');
  await page.getByRole('tab', { name: /upload documents/i }).click();
  const card = page.getByRole('region', { name: /Turn on AI document extraction for/ });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Synthetic or test documents only.');
  await expect(card).toContainText('Every attempt counts, including attempts that fail and retries of the same document.');
  await expect(page.getByRole('button', { name: 'Check AI availability' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Extract data' })).toBeDisabled();

  const turnOn = card.getByRole('button', { name: 'Turn on AI extraction' });
  await expect(turnOn).toBeDisabled();
  await card.getByRole('checkbox', { name: /I am allowed to turn this on/ }).check();
  await turnOn.click();

  await expect(page.getByText('AI document extraction is now on for this organization. Upload synthetic or test documents only.')).toBeVisible();
  await expect(card).toHaveCount(0);
  expect(api.legacyConsentRequests).toBe(1);

  await page.locator('#document-upload-input').setInputFiles({
    name: 'synthetic-bill.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 synthetic'),
  });
  await page.getByRole('button', { name: 'Extract data' }).click();
  await expect.poll(() => api.uploadRequests).toBe(1);
  await expect.poll(() => api.extractionRequests).toBe(1);
  api.releaseExtraction();
  const documentRow = page.getByRole('row').filter({ hasText: 'synthetic-bill.pdf' });
  await expect(documentRow).toContainText('Ready for Review');
  expect(api.legacyConsentRequests).toBe(1);

  failures.assertClean(api.unexpectedRequests);
});
