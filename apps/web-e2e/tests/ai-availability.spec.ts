import { expect, test } from '@playwright/test';
import {
  AI_STATUS_ENABLED,
  AI_STATUS_NOT_CONFIGURED,
  createCarbonLiteApiState,
  installCarbonLiteApiMock,
} from '../support/mock-api';
import {
  authenticateTestUser,
  monitorCriticalFailures,
} from '../support/smoke-test';

test('@smoke Check AI availability confirms an unchanged answer, then enables extraction', async ({ page }) => {
  const api = createCarbonLiteApiState();
  api.aiStatus = AI_STATUS_NOT_CONFIGURED;
  const failures = monitorCriticalFailures(page);
  await authenticateTestUser(page);
  await installCarbonLiteApiMock(page, api);

  await page.goto('/upload');
  await page.getByRole('tab', { name: /upload documents/i }).click();
  const notice = page.getByRole('status', { name: 'AI document extraction is not enabled for this organization.' });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(
    'AI extraction has not been set up for this organization. Contact your CarbonLite administrator.',
  );
  await expect(page.getByRole('button', { name: 'Extract data' })).toBeDisabled();
  const requestsBeforeCheck = api.aiStatusRequests;

  // An unchanged answer is confirmed instead of looking like a dead button.
  await notice.getByRole('button', { name: 'Check AI availability' }).click();
  await expect(notice).toContainText(/Checked at .+\. Still not available\./);
  expect(api.aiStatusRequests).toBe(requestsBeforeCheck + 1);
  await expect(page.getByRole('button', { name: 'Extract data' })).toBeDisabled();

  // Once an authorization is recorded, the re-check enables extraction.
  api.aiStatus = AI_STATUS_ENABLED;
  await notice.getByRole('button', { name: 'Check AI availability' }).click();
  await expect(page.getByText('AI document extraction is now available for this organization.')).toBeVisible();
  await expect(page.getByRole('status', { name: /AI document extraction is not enabled/ })).toHaveCount(0);
  await page.locator('#document-upload-input').setInputFiles({
    name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 synthetic'),
  });
  await expect(page.getByRole('button', { name: 'Extract data' })).toBeEnabled();
  expect(api.extractionRequests).toBe(0);
  expect(api.uploadRequests).toBe(0);

  failures.assertClean(api.unexpectedRequests);
});
