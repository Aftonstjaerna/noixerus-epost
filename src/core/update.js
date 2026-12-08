// Uppdateringar: var versionsfilerna ligger och hur de jämförs. Själva hämtningen sker i
// respektive plattform (Electron-huvudprocessen, Android-pluginet).
export const UPDATE_BASE = 'https://github.com/Aftonstjaerna/noixerus-epost/releases/download/senaste/';

// Returnerar sant om versionen remote är nyare än local (1.2.10 > 1.2.9).
export function isNewer(remote, local) {
  const a = String(remote || '').split('.').map((n) => parseInt(n, 10) || 0);
  const b = String(local || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}
