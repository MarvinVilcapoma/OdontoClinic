// Genera src/environments/environment.ts desde la variable de entorno API_URL (por ejemplo, en Vercel).
//   API_URL   https://odontoclinic-api.tu-dominio.com/api
// Si no está definida, deja el archivo como está.
import fs from 'node:fs';

const { API_URL } = process.env;
if (!API_URL) {
  console.log('entorno: sin API_URL; se usa src/environments/environment.ts tal cual.');
  process.exit(0);
}
const archivo = new URL('../src/environments/environment.ts', import.meta.url);
fs.writeFileSync(archivo, `// Generado por scripts/entorno.mjs en el despliegue.
export const environment = {
  production: true,
  apiUrl: ${JSON.stringify(API_URL.replace(/\/$/, ''))},
};
`);
console.log('entorno: environment.ts generado para', API_URL);
