import type { Estudio } from '@/lib/estudio';
import { euros } from '@/lib/dinero';
import type { TarjetaRegalo } from '@/lib/types';

const fecha = (f: string) => f.split('-').reverse().join('/');
const DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const SANS = '"Manrope Variable", system-ui, sans-serif';

/** La tarjeta regalo como foto (PNG, mismo diseño que la impresa) para mandarla por WhatsApp. */
export async function fotoRegalo(estudio: Estudio, t: TarjetaRegalo): Promise<File> {
  const W = 1480, H = 1050, P = 90;
  await Promise.all([document.fonts.load(`700 150px ${DISPLAY}`), document.fonts.load(`600 30px ${SANS}`)]);
  const logo = new Image();
  logo.src = '/logo-blanco.png';
  await logo.decode().catch(() => {});

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const texto = (s: string, x: number, y: number, font: string, color: string, opc: { align?: CanvasTextAlign; espacio?: string; max?: number } = {}) => {
    g.font = font;
    g.fillStyle = color;
    g.textAlign = opc.align ?? 'left';
    g.letterSpacing = opc.espacio ?? '0px';
    g.fillText(s, x, y, opc.max);
  };

  g.fillStyle = '#0d0c11';
  g.fillRect(0, 0, W, H);
  // El sol del atardecer, arriba a la derecha.
  const sol = g.createLinearGradient(W - 700, 0, W, 500);
  sol.addColorStop(0, '#8f86d8');
  sol.addColorStop(0.55, '#d07fa8');
  sol.addColorStop(1, '#f4a35e');
  g.globalAlpha = 0.9;
  g.fillStyle = sol;
  g.beginPath();
  g.arc(W - 130, 130, 350, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;

  if (logo.complete && logo.naturalWidth) g.drawImage(logo, P, P, 110, 110);
  texto(estudio.nombre.toUpperCase(), P + 140, P + 70, `700 40px ${DISPLAY}`, '#f4eff6', { max: 760 });

  texto('TARJETA REGALO', P, 400, `600 30px ${SANS}`, '#a89fb5', { espacio: '9px' });
  texto(euros(t.importe_cents), P - 6, 560, `700 150px ${DISPLAY}`, '#f4eff6');
  const quien = [t.para ? `Para ${t.para}` : '', t.comprador ? `De ${t.comprador}` : ''].filter(Boolean).join(' · ');
  if (quien) texto(quien, P, 640, `500 36px ${SANS}`, '#f4eff6', { max: W - 2 * P });

  texto('Código', P, 840, `500 28px ${SANS}`, '#a89fb5');
  texto(t.codigo, P, 905, `600 54px ui-monospace, Menlo, monospace`, '#f4eff6', { espacio: '8px' });
  texto(`Válida hasta el ${fecha(t.caduca)} · Enséñala al pagar tu tatuaje`, P, H - P, `500 28px ${SANS}`, '#a89fb5', { max: 760 });
  if (estudio.direccion) texto(estudio.direccion, W - P, 850, `600 28px ${SANS}`, '#f4eff6', { align: 'right', max: 620 });
  const contacto = [estudio.telefono, estudio.instagram && `@${estudio.instagram}`].filter(Boolean).join(' · ');
  if (contacto) texto(contacto, W - P, 905, `500 28px ${SANS}`, '#a89fb5', { align: 'right', max: 620 });

  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png'));
  return new File([blob], `tarjeta-regalo-${t.codigo}.png`, { type: 'image/png' });
}
