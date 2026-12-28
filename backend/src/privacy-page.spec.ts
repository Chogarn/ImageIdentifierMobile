import { privacyPage } from './privacy-page';

describe('privacyPage', () => {
  it('muestra el responsable y el contacto, sin dejar pasar HTML', () => {
    const html = privacyPage({ name: 'Ana <b>', email: 'ana@x.com' });

    expect(html).toContain('El responsable de tus datos es Ana &#60;b&#62;.');
    expect(html).toContain('href="mailto:ana@x.com"');
  });

  it('sin configurar, no deja huecos', () => {
    const html = privacyPage({});

    expect(html).toContain('escribile a quien te pasó la app');
    expect(html).not.toContain('undefined');
  });
});
