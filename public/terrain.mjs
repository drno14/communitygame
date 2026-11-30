// Gemeinsame Gelände-Funktion (Server + Browser)
export const R = 145; // begehbarer Radius
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function n2(x, z) {
  return Math.sin(x * 0.045) * Math.cos(z * 0.04) * 0.5 +
    Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.1 + 0.7) * 0.25 +
    Math.sin(x * 0.23 + z * 0.19) * 0.08;
}
export function height(x, z) {
  const d = Math.hypot(x, z);
  let h = 3.5 + n2(x, z) * 7;
  const f = smooth(0, 24, d);
  h = 3 * (1 - f) + h * f;          // flacher Startplatz
  h -= smooth(115, 165, d) * 14;    // Insel: Küste und Meer
  return h;
}
