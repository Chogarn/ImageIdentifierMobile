# ImageIdentifier — Web (Next.js)

Primera versión del proyecto, hecha como paso de aprendizaje antes de pasar a mobile. Usa el mismo [backend](../backend).

Tiene registro, login, identificación por foto e historial de plantas y animales. Las funciones que vinieron después (fotos guardadas, fichas con detalles, diagnóstico de salud) están solo en la [app mobile](../mobile).

## Correrlo en local

```bash
npm install
echo NEXT_PUBLIC_API_URL=http://localhost:3001 > .env.local
npm run dev        # http://localhost:3000
```

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS.
