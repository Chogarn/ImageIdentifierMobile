import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DOWNLOAD_URL, landingPage } from './landing-page';

describe('landingPage', () => {
  const html = landingPage();

  it('todos los archivos que usa existen en public', () => {
    const files = [...html.matchAll(/\/landing\/[\w.-]+/g)].map(([f]) => f);

    expect(files.length).toBeGreaterThan(10);
    const missing = files.filter(
      (file) => !existsSync(join(__dirname, '../public', file)),
    );
    expect(missing).toEqual([]);
  });

  it('lleva a la descarga y a la privacidad', () => {
    expect(html).toContain(`href="${DOWNLOAD_URL}"`);
    expect(html).toContain('href="/privacidad"');
  });

  it('no trae scripts en el HTML, porque helmet los bloquea', () => {
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)|\son\w+="/);
  });
});
