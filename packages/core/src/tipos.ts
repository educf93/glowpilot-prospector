/** Un negocio tal como lo devuelve Google Maps (y, si se revisó, su Instagram). Solo datos reales. */
export interface Lugar {
  placeId: string;
  nombre: string;
  categoria: string;
  direccion?: string;
  ciudad?: string;
  lat: number;
  lng: number;
  telefono?: string;
  web?: string;
  rating?: number;
  resenas?: number;
  /** Enlaces del botón "Reservar" de Google y similares. */
  enlacesReserva: string[];
  correos: string[];
  instagram?: string;
  cerrado?: boolean;
  /** Resultado de revisar la bio de Instagram (nivel 1b). */
  bioInstagram?: { texto: string; enlace?: string };
}

export type Grado = 'A' | 'B' | 'C';
export type Canal = 'correo' | 'instagram';

export interface Evaluacion {
  califica: boolean;
  motivoDescarte?: string;
  /** 0-100. Prioridad según perfil-cliente.md; no es una probabilidad calibrada. */
  puntuacion: number;
  grado?: Grado;
  senales: string[];
  movil: boolean;
  canales: Canal[];
}

export interface Resultado {
  lugar: Lugar;
  evaluacion: Evaluacion;
}

export interface Borrador {
  placeId: string;
  canal: Canal;
  destino: string;
  asunto?: string;
  asuntoAlternativo?: string;
  cuerpo: string;
  angulo: string;
}

export interface Zona {
  centro: { lat: number; lng: number };
  radioKm: number;
}

export const ETAPAS = ['nuevo', 'contactado', 'respondio', 'llamada', 'cliente', 'descartado', 'no_contactar'] as const;
export type Etapa = (typeof ETAPAS)[number];
