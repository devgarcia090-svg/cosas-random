'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

/** Reduce la foto en el propio móvil (máx. 1600 px, JPEG) para que suba rápido. */
export async function comprimir(archivo: File): Promise<Blob> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No se pudo leer la imagen'));
      i.src = url;
    });
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return await new Promise<Blob>((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo preparar la imagen'))), 'image/jpeg', 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Sube las fotos a la carpeta privada del tatuador (<estudio>/<tatuador>/) y devuelve sus rutas.
 * La web pública sube con el cliente anónimo; el panel, con la sesión.
 */
export async function subirFotos(estudioId: string, tatuadorId: string, archivos: File[], sb: SupabaseClient = supabase()): Promise<string[]> {
  const rutas: string[] = [];
  for (const archivo of archivos) {
    const blob = await comprimir(archivo);
    const ruta = `${estudioId}/${tatuadorId}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('referencias').upload(ruta, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    rutas.push(ruta);
  }
  return rutas;
}
