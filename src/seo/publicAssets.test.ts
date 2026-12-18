import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// D9-B follow-up: everything in public/ is copied into the production build and served
// publicly. Internal QA fixtures belong in the repo-root test-fixtures/ folder instead.
const root = resolve(__dirname, '../..');
const publicDir = join(root, 'public');

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [relative(publicDir, path)];
  });
}

describe('publicly served static files', () => {
  it('contain no internal test fixtures or archives', () => {
    const files = listFiles(publicDir);
    expect(files.filter((file) => /(^|\/)test-fixtures(\/|$)|fixture|\.zip$/i.test(file))).toEqual([]);
  });

  it('keep the in-app sample documents under public/demo', () => {
    for (const file of ['sample-fuel-invoice.pdf', 'sample-utility-bill.pdf', 'sample-activity-data.csv']) {
      expect(existsSync(join(publicDir, 'demo', file)), file).toBe(true);
    }
  });

  it('generate the Canadian utility QA fixtures outside public/', () => {
    const script = readFileSync(join(root, 'scripts/generate-carbonlite-test-fixtures.mjs'), 'utf8');
    expect(script).toMatch(/path\.join\(root, 'test-fixtures', 'canadian-utility-bills'\)/);
    expect(script).not.toMatch(/'public'/);
    expect(existsSync(join(root, 'test-fixtures/canadian-utility-bills/manifest.csv'))).toBe(true);
  });
});
