/** Valores admitidos en los campos de selección. Deben coincidir con .pages.yml. */
export const ICONOS = ['suelo', 'nutricion', 'silicio', 'biofertilizantes', 'agroecologia', 'agua', 'clima'] as const;
export const TIPOS_TRAYECTORIA = ['cargo', 'formacion', 'estancia', 'colaboracion'] as const;
export const PAISES = ['CU', 'CA', 'BR', 'EC', 'CL'] as const;
export const TIPOS_PUBLICACION = ['articulo', 'capitulo', 'editorial', 'preprint'] as const;
export const TEMAS = [
  'silicio',
  'cambio-climatico',
  'estequiometria',
  'nutricion-mineral',
  'estres-amonio',
  'forrajeras',
  'biofertilizantes',
  'suelos',
  'salinidad',
] as const;
export const NIVELES = ['pregrado', 'posgrado'] as const;

export type Pais = (typeof PAISES)[number];
export type TipoTrayectoria = (typeof TIPOS_TRAYECTORIA)[number];

export const NOMBRES_TIPO_TRAYECTORIA: Record<TipoTrayectoria, string> = {
  cargo: 'Cargo',
  formacion: 'Formación',
  estancia: 'Estancia',
  colaboracion: 'Colaboración',
};

export const NOMBRES_PAIS: Record<Pais, string> = {
  CU: 'Cuba',
  CA: 'Canadá',
  BR: 'Brasil',
  EC: 'Ecuador',
  CL: 'Chile',
};

export const NOMBRES_TEMA: Record<(typeof TEMAS)[number], string> = {
  silicio: 'Silicio',
  'cambio-climatico': 'Cambio climático',
  estequiometria: 'Estequiometría',
  'nutricion-mineral': 'Nutrición mineral',
  'estres-amonio': 'Estrés por amonio',
  forrajeras: 'Forrajeras',
  biofertilizantes: 'Biofertilizantes',
  suelos: 'Suelos',
  salinidad: 'Salinidad',
};

export const NOMBRES_TIPO: Record<(typeof TIPOS_PUBLICACION)[number], string> = {
  articulo: 'Artículo',
  capitulo: 'Capítulo',
  editorial: 'Editorial',
  preprint: 'Preprint',
};
