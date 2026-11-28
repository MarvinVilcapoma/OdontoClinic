// Genera src/environments/environment.ts desde variables de entorno (por ejemplo, las de Vercel).
//   SUPABASE_URL   https://TU_REF.supabase.co
//   SUPABASE_KEY   clave pública (publishable/anon). Nunca la secreta.
//   API_URL        https://tu-api.onrender.com/api
// Si falta alguna, deja el archivo como está.
import fs from 'node:fs';

const { SUPABASE_URL, SUPABASE_KEY, API_URL } = process.env;
if (!SUPABASE_URL || !SUPABASE_KEY || !API_URL) {
  console.log('entorno: faltan SUPABASE_URL, SUPABASE_KEY o API_URL; se usa src/environments/environment.ts tal cual.');
  process.exit(0);
}
if (/secret|service_role/i.test(SUPABASE_KEY)) {
  console.error('entorno: SUPABASE_KEY parece la clave secreta. Usa la clave pública (publishable/anon).');
  process.exit(1);
}
const archivo = new URL('../src/environments/environment.ts', import.meta.url);
fs.writeFileSync(archivo, `// Generado por scripts/entorno.mjs en el despliegue.
export const environment = {
  production: true,
  supabaseUrl: ${JSON.stringify(SUPABASE_URL)},
  supabaseKey: ${JSON.stringify(SUPABASE_KEY)},
  apiUrl: ${JSON.stringify(API_URL.replace(/\/$/, ''))},
};
`);
console.log('entorno: environment.ts generado para', SUPABASE_URL, '·', API_URL);
