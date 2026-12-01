export type Tatuador = { id: string; slug: string; nombre: string; orden: number };

/** Hueco ocupado: lo único que ve el público. */
export type Ocupacion = { tatuador_id: string; fecha: string; inicio: string; fin: string };

export type Reserva = Ocupacion & {
  id: string;
  cliente: string;
  contacto: string;
  nota: string;
  precio_cents: number | null;
  entregado_cents: number;
  fotos?: string[];
};

export type Solicitud = {
  id: string;
  tatuador_id: string;
  nombre: string;
  contacto: string;
  idea: string;
  fecha_preferida: string | null;
  franja: 'mañana' | 'tarde' | 'indiferente';
  estado: 'pendiente' | 'aceptada' | 'rechazada';
  created_at: string;
  fotos?: string[];
};

export type Horario = { tatuador_id: string; dia: number; abierto: boolean; abre: string; cierra: string };

export type Cierre = { id: string; tatuador_id: string; desde: string; hasta: string; motivo?: string };
