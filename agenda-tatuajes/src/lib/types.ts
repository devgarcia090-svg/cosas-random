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
  /** Precio menos lo entregado (lo calcula la base de datos); null si no tiene precio. */
  falta_cents?: number | null;
  fotos?: string[];
  /** Fotos del tatuaje terminado. */
  fotos_final?: string[];
  cliente_id?: string | null;
  /** Cuándo se mandaron los cuidados del tatuaje y cuándo se preguntó por la curación. */
  cuidados_at?: string | null;
  seguimiento_at?: string | null;
};

/** Foto de un trabajo terminado publicada en la web. */
export type FotoGaleria = { id: string; tatuador_id: string; reserva_id?: string | null; origen?: string; ruta: string; titulo: string; created_at: string };

/** Ficha de cliente (cada tatuador tiene los suyos; se crea sola al guardar una cita). */
export type Cliente = { id: string; tatuador_id: string; nombre: string; contacto: string; notas: string; created_at: string };

/** Consentimiento informado de una cita: se prepara en el panel y lo firma el cliente con un enlace. */
export type Consentimiento = {
  id: string;
  tatuador_id: string;
  reserva_id: string | null;
  cliente_id: string | null;
  token: string;
  created_at: string;
  firmado_at: string | null;
  /** Si cubre esta cita con el consentimiento firmado de otra sesión de la misma pieza. */
  reutiliza?: string | null;
};

export type FormaPago = 'efectivo' | 'tarjeta' | 'bizum' | 'transferencia';

/** Un cobro de una reserva, con su día y su forma (null en los apuntados antes de existir la forma). */
export type Pago = {
  id: string;
  reserva_id: string;
  tatuador_id: string;
  fecha: string;
  importe_cents: number;
  forma: FormaPago | null;
  reservas?: { cliente: string; fecha: string } | null;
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
