import { DEFAULT_CATEGORIES, normalizeCategoryName } from "./categories";

export type OfficialCategory = (typeof DEFAULT_CATEGORIES)[number];

export type ClassificationRule = {
  keys: readonly string[];
  categoria: OfficialCategory;
  grupo: string;
};

export type ProductClassification = {
  categoria: OfficialCategory;
  grupo: string;
};

type CompiledRule = {
  categoria: OfficialCategory;
  grupo: string;
  patterns: Array<{ value: string; exactWord: boolean }>;
};

const IGNORED_FALLBACK_WORDS = new Set([
  "rep",
  "art",
  "cod",
  "mod",
  "nro",
  "num",
  "ref",
  "para",
  "con",
  "sin",
  "del",
  "las",
  "los",
  "por",
  "una",
  "uno",
]);

/**
 * Diccionario jerárquico de clasificación ferretera.
 * Ordenado de reglas/frases más específicas a reglas más generales.
 */
export const CLASSIFICATION_RULES: readonly ClassificationRule[] = [
  // === Herramientas Eléctricas ("H. Eléctricas") ===
  {
    keys: ["amoladora", "esmeriladora", "esmeril angular", "esmeril de banco"],
    categoria: "H. Eléctricas",
    grupo: "Amoladoras",
  },
  {
    keys: ["rotomartillo"],
    categoria: "H. Eléctricas",
    grupo: "Rotomartillos",
  },
  {
    keys: ["martillo demoledor", "demoledor"],
    categoria: "H. Eléctricas",
    grupo: "Demoledores",
  },
  {
    keys: ["taladro", "agujereadora"],
    categoria: "H. Eléctricas",
    grupo: "Taladros",
  },
  {
    keys: [
      "atornillador electrico",
      "atornillador inalambrico",
      "atornillador bateria",
      "atornillador drywall",
      "atornillador impacto",
      "atornillador",
    ],
    categoria: "H. Eléctricas",
    grupo: "Atornilladores",
  },
  {
    keys: ["llave de impacto", "llave impacto"],
    categoria: "H. Eléctricas",
    grupo: "Llaves de Impacto",
  },
  {
    keys: [
      "sierra circular",
      "sierra caladora",
      "sierra ingletadora",
      "sierra sensitiva",
      "sierra sable",
      "sierra de banco",
      "sierra sin fin",
      "caladora",
      "ingletadora",
      "sensitiva",
      "serrucho electrico",
    ],
    categoria: "H. Eléctricas",
    grupo: "Sierras e Ingletadoras",
  },
  {
    keys: ["soldadora", "inverter", "soldador arco", "soldador mig", "soldador tig"],
    categoria: "H. Eléctricas",
    grupo: "Soldadoras",
  },
  {
    keys: ["compresor"],
    categoria: "H. Eléctricas",
    grupo: "Compresores",
  },
  {
    keys: ["generador", "grupo electrogeno"],
    categoria: "H. Eléctricas",
    grupo: "Generadores",
  },
  {
    keys: ["cepillo electrico", "garlopa electrica"],
    categoria: "H. Eléctricas",
    grupo: "Cepillos Eléctricos",
  },
  {
    keys: ["lijadora"],
    categoria: "H. Eléctricas",
    grupo: "Lijadoras",
  },
  {
    keys: ["fresadora", "rebajador", "router"],
    categoria: "H. Eléctricas",
    grupo: "Fresadoras",
  },
  {
    keys: [
      "pistola de calor",
      "pistola calor",
      "pistola de pintar",
      "pistola pintar",
      "pistola encoladora",
      "pistola silicona",
    ],
    categoria: "H. Eléctricas",
    grupo: "Pistolas",
  },
  {
    keys: ["minitorno", "dremel"],
    categoria: "H. Eléctricas",
    grupo: "Minitornos",
  },
  {
    keys: ["lustradora", "pulidora"],
    categoria: "H. Eléctricas",
    grupo: "Pulidoras",
  },
  {
    keys: ["hormigonera", "mezcladora cemento"],
    categoria: "H. Eléctricas",
    grupo: "Hormigoneras",
  },

  // === Jardín ("Jardín") ===
  {
    keys: ["motosierra", "electrosierra"],
    categoria: "Jardín",
    grupo: "Motosierras",
  },
  {
    keys: ["desmalezadora", "bordeadora", "motoguadana", "cortacerco"],
    categoria: "Jardín",
    grupo: "Desmalezadoras y Bordeadora",
  },
  {
    keys: ["cortadora de cesped", "cortadora cesped", "tractor cortacesped", "rapicort"],
    categoria: "Jardín",
    grupo: "Cortadoras de Césped",
  },
  {
    keys: ["sopladora", "aspiradora", "aspirador"],
    categoria: "Jardín",
    grupo: "Sopladoras y Aspiradoras",
  },
  {
    keys: ["hidrolavadora"],
    categoria: "Jardín",
    grupo: "Hidrolavadoras",
  },
  {
    keys: ["manguera"],
    categoria: "Jardín",
    grupo: "Mangueras",
  },
  {
    keys: ["pulverizador", "fumigador"],
    categoria: "Jardín",
    grupo: "Pulverizadores",
  },
  {
    keys: ["ahoyadora"],
    categoria: "Jardín",
    grupo: "Ahoyadoras",
  },
  {
    keys: [
      "pala ",
      "palita",
      "pico ",
      "rastrillo",
      "hacha",
      "machete",
      "tijera de podar",
      "tijera poda",
      "podadora",
      "azada",
      "horquilla",
    ],
    categoria: "Jardín",
    grupo: "Herramientas de Jardín",
  },
  {
    keys: ["maceta"],
    categoria: "Jardín",
    grupo: "Macetas",
  },
  {
    keys: [
      "aspersor",
      "riego",
      "regador",
      "lanza riego",
      "pistola riego",
      "acople manguera",
      "acople rapido manguera",
    ],
    categoria: "Jardín",
    grupo: "Riego",
  },
  {
    keys: ["tanza", "carretel"],
    categoria: "Jardín",
    grupo: "Accesorios de Jardín",
  },

  // === Automotor ("Automotor") ===
  {
    keys: ["bateria auto", "cargador de bateria", "cargador bateria", "arrancador"],
    categoria: "Automotor",
    grupo: "Baterías",
  },
  {
    keys: ["crique carrito", "crique botella", "crique hidraulico", "crique tijera", "crique", "gato hidraulico"],
    categoria: "Automotor",
    grupo: "Criques",
  },
  {
    keys: ["llave cruz"],
    categoria: "Automotor",
    grupo: "Llaves Cruz",
  },
  {
    keys: ["aceite", "lubricante", "wd40", "wd 40", "grasa "],
    categoria: "Automotor",
    grupo: "Aceites y Lubricantes",
  },
  {
    keys: ["sacabujia", "bujia"],
    categoria: "Automotor",
    grupo: "Bujías",
  },
  {
    keys: ["inflador", "manometro neumatico", "calibrador neumatico"],
    categoria: "Automotor",
    grupo: "Infladores y Arrancadores",
  },
  {
    keys: ["filtro aceite", "filtro aire", "filtro combustible", "filtro "],
    categoria: "Automotor",
    grupo: "Filtros",
  },
  {
    keys: ["correa "],
    categoria: "Automotor",
    grupo: "Correas",
  },
  {
    keys: ["eslinga", "malacate", "aparejo", "tensor carga", "zuncho"],
    categoria: "Automotor",
    grupo: "Eslingas y Sujeción",
  },

  // === Sanitarios e instalaciones ("Sanitarios e instalaciones") ===
  {
    keys: ["griferia", "canilla", "monocomando", "mezcladora", "ducha", "duchador", "flor de ducha"],
    categoria: "Sanitarios e instalaciones",
    grupo: "Griferías",
  },
  {
    keys: [
      "bomba de agua",
      "bomba sumergible",
      "bomba centrifuga",
      "bomba periferica",
      "bomba presurizadora",
      "motobomba",
      "electrobomba",
      "bomba ",
    ],
    categoria: "Sanitarios e instalaciones",
    grupo: "Bombas de Agua",
  },
  {
    keys: ["termofusora", "termofusion", "boquilla termofusion"],
    categoria: "Sanitarios e instalaciones",
    grupo: "Termofusión",
  },
  {
    keys: ["valvula", "llave de paso", "llave esferica", "flotante"],
    categoria: "Sanitarios e instalaciones",
    grupo: "Válvulas",
  },
  {
    keys: ["cano ", "caneria", "tubo pvc", "tubo ppn", "tubo agua", "tubo gas", "tubo termofusion", "flexible "],
    categoria: "Sanitarios e instalaciones",
    grupo: "Caños y Flexibles",
  },
  {
    keys: [
      "codo ",
      "te pvc",
      "te ppn",
      "te fusion",
      "te galvanizad",
      "te rosca",
      "te bronce",
      "te polipropileno",
      "cupla",
      "buje reduccion",
      "niple",
      "union doble",
      "acople",
      "reduccion",
      "tapon ",
      "montura",
      "brida",
      "ramal",
    ],
    categoria: "Sanitarios e instalaciones",
    grupo: "Conexiones",
  },
  {
    keys: ["sifon", "sopapa", "rejilla", "desague", "pileta de patio", "camara septica"],
    categoria: "Sanitarios e instalaciones",
    grupo: "Desagües",
  },
  {
    keys: ["oring", "o ring", "junta ", "reten ", "cuerito", "teflon", "sella rosca", "cinta teflon"],
    categoria: "Sanitarios e instalaciones",
    grupo: "O-Rings y Juntas",
  },
  {
    keys: ["tanque de agua", "tanque agua", "cisterna"],
    categoria: "Sanitarios e instalaciones",
    grupo: "Tanques de Agua",
  },
  {
    keys: [
      "inodoro",
      "bidet",
      "bacha",
      "lavatorio",
      "mingitorio",
      "mochila inodoro",
      "asiento inodoro",
      "tapa inodoro",
      "vanitory",
      "pileta cocina",
      "sanitario",
    ],
    categoria: "Sanitarios e instalaciones",
    grupo: "Sanitarios",
  },
  {
    keys: ["calefon", "termotanque", "estufa", "calefactor"],
    categoria: "Sanitarios e instalaciones",
    grupo: "Calefacción y Agua Caliente",
  },

  // === Materiales Eléctricos ("Materiales Eléctricos") ===
  {
    keys: ["cable ", "cablecanal", "canaleta"],
    categoria: "Materiales Eléctricos",
    grupo: "Cables y Canaletas",
  },
  {
    keys: [
      "lampara",
      "foco",
      "reflector",
      "farol",
      "liston led",
      "tubo led",
      "plafon",
      "aplique",
      "tortuga",
      "guirnalda",
      "iluminacion",
      "led ",
      "velador",
      "linterna",
    ],
    categoria: "Materiales Eléctricos",
    grupo: "Iluminación",
  },
  {
    keys: ["termica", "disyuntor", "termomagnetica", "diferencial", "guardamotor", "contactor"],
    categoria: "Materiales Eléctricos",
    grupo: "Térmicas y Disyuntores",
  },
  {
    keys: ["interruptor", "llave de luz", "tecla ", "pulsador", "dimmer", "fotocelula", "temporizador"],
    categoria: "Materiales Eléctricos",
    grupo: "Llaves y Puntos",
  },
  {
    keys: ["tomacorriente", "toma ", "enchufe"],
    categoria: "Materiales Eléctricos",
    grupo: "Tomas y Enchufes",
  },
  {
    keys: ["prolongador", "zapatilla electrica", "zapatilla ", "alargue"],
    categoria: "Materiales Eléctricos",
    grupo: "Prolongadores",
  },
  {
    keys: [
      "caja rectangular",
      "caja octogonal",
      "caja estanca",
      "caja embutir",
      "caja exterior",
      "caja termica",
      "gabinete",
      "tablero",
    ],
    categoria: "Materiales Eléctricos",
    grupo: "Cajas Eléctricas",
  },
  {
    keys: ["bastidor", "modulo ", "tapa bastidor", "tapa ciega", "kalop"],
    categoria: "Materiales Eléctricos",
    grupo: "Módulos y Bastidores",
  },
  {
    keys: ["cinta aisladora", "cinta aislante"],
    categoria: "Materiales Eléctricos",
    grupo: "Cintas Aisladoras",
  },
  {
    keys: ["ficha macho", "ficha hembra", "ficha adaptador", "adaptador electrico", "ficha ", "portalamp"],
    categoria: "Materiales Eléctricos",
    grupo: "Fichas Eléctricas",
  },
  {
    keys: ["bornera", "terminal electrico", "terminal pala", "terminal ojal", "terminal pin", "terminal "],
    categoria: "Materiales Eléctricos",
    grupo: "Terminales",
  },
  {
    keys: ["tester", "multimetro", "pinza amperometrica", "buscapolo", "busca polo"],
    categoria: "Materiales Eléctricos",
    grupo: "Instrumentos de Medición",
  },
  {
    keys: ["precinto", "grampa cable"],
    categoria: "Materiales Eléctricos",
    grupo: "Precintos y Sujeción",
  },

  // === Materiales ("Materiales") ===
  {
    keys: ["cemento", "cal ", "arena", "yeso", "revoque", "pastina", "mezcla"],
    categoria: "Materiales",
    grupo: "Áridos y Cementos",
  },
  {
    keys: ["ladrillo", "bloque ", "vigueta"],
    categoria: "Materiales",
    grupo: "Ladrillos",
  },
  {
    keys: [
      "pegamento",
      "adhesivo",
      "silicona",
      "sellador",
      "masilla",
      "poxipol",
      "poxiran",
      "fastix",
      "suprabond",
      "tecbond",
      "cola vinilica",
      "espuma poliuretano",
      "anclaje quimico",
    ],
    categoria: "Materiales",
    grupo: "Pegamentos y Selladores",
  },
  {
    keys: ["membrana", "asfaltica", "impermeabilizante"],
    categoria: "Materiales",
    grupo: "Membranas",
  },
  {
    keys: [
      "pintura",
      "esmalte",
      "barniz",
      "latex",
      "sintetico",
      "acrilico",
      "aerosol",
      "impregnante",
      "convertidor",
      "antioxido",
      "enduidos",
      "enduido",
      "lasur",
      "cetol",
    ],
    categoria: "Materiales",
    grupo: "Pinturas",
  },
  {
    keys: ["thinner", "aguarras", "solvente", "removedor"],
    categoria: "Materiales",
    grupo: "Solventes",
  },
  {
    keys: ["rodillo", "pincel", "pinceleta", "bandeja pintor", "cinta pintor", "cinta enmascarar", "cinta papel"],
    categoria: "Materiales",
    grupo: "Accesorios para Pintar",
  },
  {
    keys: ["chapa "],
    categoria: "Materiales",
    grupo: "Chapas",
  },
  {
    keys: ["hierro", "malla sima", "malla ", "perfil ", "angulo "],
    categoria: "Materiales",
    grupo: "Hierros y Perfiles",
  },
  {
    keys: ["alambre"],
    categoria: "Materiales",
    grupo: "Alambres",
  },
  {
    keys: ["soga", "cuerda", "piola", "hilo "],
    categoria: "Materiales",
    grupo: "Sogas y Cuerdas",
  },
  {
    keys: ["cadena"],
    categoria: "Materiales",
    grupo: "Cadenas",
  },
  {
    keys: ["escalera", "andamio"],
    categoria: "Materiales",
    grupo: "Escaleras",
  },
  {
    keys: ["carretilla"],
    categoria: "Materiales",
    grupo: "Carretillas",
  },
  {
    keys: ["media sombra", "lona", "nylon", "film "],
    categoria: "Materiales",
    grupo: "Lonas y Cobertores",
  },

  // === Accesorios y Herramientas ("Accesorios y Herramientas") ===
  {
    keys: [
      "semimascara",
      "mascara",
      "careta",
      "protector auditivo",
      "protector facial",
      "antiparra",
      "lente seguridad",
      "anteojo",
      "guante",
      "casco",
      "arnes",
      "delantal",
      "barbijo",
      "faja lumbar",
      "botin",
      "zapato seguridad",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Protección Personal",
  },
  {
    keys: ["destornillador", "buscapolo", "phillips", "torx", "punta ph", "punta torx", "punta plana"],
    categoria: "Accesorios y Herramientas",
    grupo: "Destornilladores",
  },
  {
    keys: [
      "pinza",
      "alicate",
      "tenaza",
      "pico de loro",
      "pelacable",
      "crimpeadora",
      "sacaseguro",
      "pinza perro",
      "pinza fuerza",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Pinzas y Alicates",
  },
  {
    keys: [
      "bocallave",
      "llave tubo",
      "llave criquet",
      "criquet",
      "manija de fuerza",
      "manija t",
      "barra extension",
      "movimiento universal",
      "adaptador impacto",
      "adaptador bocallave",
      "juego de tubos",
      "set de tubos",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Tubos y Bocallaves",
  },
  {
    keys: [
      "llave combinada",
      "llave francesa",
      "llave inglesa",
      "llave estriada",
      "llave abierta",
      "llave allen",
      "llave torx",
      "llave stilson",
      "llave cano",
      "llave ajustable",
      "llave fija",
      "llaves",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Llaves Manuales",
  },
  {
    keys: ["martillo", "maza", "maceta", "combo "],
    categoria: "Accesorios y Herramientas",
    grupo: "Martillos y Mazas",
  },
  {
    keys: ["mecha", "broca", "sierra copa", "copa diamantada", "cincel", "punta sds", "mandril"],
    categoria: "Accesorios y Herramientas",
    grupo: "Mechas y Cinceles",
  },
  {
    keys: [
      "disco ",
      "discos",
      "flap",
      "lija",
      "abrasivo",
      "cepillo copa",
      "cepillo circular",
      "cepillo alambre",
      "cepillo acero",
      "piedra esmeril",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Discos",
  },
  {
    keys: ["punta ", "puntas", "porta punta", "portapunta", "adaptador"],
    categoria: "Accesorios y Herramientas",
    grupo: "Puntas y Adaptadores",
  },
  {
    keys: [
      "cinta metrica",
      "ruleta",
      "metro ",
      "escuadra",
      "nivel ",
      "medidor",
      "calibre",
      "plomada",
      "chocla",
      "falsa escuadra",
      "regla",
      "micrometro",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Medición y Trazado",
  },
  {
    keys: ["serrucho", "arco de sierra", "hoja de sierra", "hoja sierra", "segueta"],
    categoria: "Accesorios y Herramientas",
    grupo: "Corte Manual",
  },
  {
    keys: ["cutter", "trincheta", "cuchilla", "repuesto cutter", "navaja", "cuchillo"],
    categoria: "Accesorios y Herramientas",
    grupo: "Cutters",
  },
  {
    keys: ["remachadora"],
    categoria: "Accesorios y Herramientas",
    grupo: "Remachadoras",
  },
  {
    keys: ["engrapadora", "engrampadora", "grapadora"],
    categoria: "Accesorios y Herramientas",
    grupo: "Engrampadoras",
  },
  {
    keys: [
      "espatula",
      "llana",
      "fratacho",
      "cuchara albanil",
      "cucharin",
      "balde albanil",
      "cortafierro",
      "puntal",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Albañilería",
  },
  {
    keys: ["formon", "gubia", "cepillo carpintero", "cepillo de mano", "escofina", "lima "],
    categoria: "Accesorios y Herramientas",
    grupo: "Carpintería",
  },
  {
    keys: ["morsa", "prensa", "sargento", "mordaza"],
    categoria: "Accesorios y Herramientas",
    grupo: "Sujeción",
  },
  {
    keys: ["soldador estano", "cautin", "estano", "decapante", "pasta soldar", "desoldador"],
    categoria: "Accesorios y Herramientas",
    grupo: "Soldadura",
  },
  {
    keys: ["electrodo", "alambre mig", "torcha", "tobera", "picos mig"],
    categoria: "Accesorios y Herramientas",
    grupo: "Electrodos y Consumibles",
  },
  {
    keys: ["tijera", "cortaperno", "cortacandado", "cortavidrio", "cortatubo", "cortacano"],
    categoria: "Accesorios y Herramientas",
    grupo: "Tijeras y Cortapernos",
  },
  {
    keys: ["sacabocado", "extractor", "prensa espiral", "compresor resorte"],
    categoria: "Accesorios y Herramientas",
    grupo: "Extractores y Sacabocados",
  },
  {
    keys: [
      "caja de herramientas",
      "caja herramienta",
      "valija",
      "bolso herramienta",
      "organizador",
      "gavetero",
      "porta herramienta",
      "cinturon herramienta",
      "carro herramienta",
      "tablero herramienta",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Cajas y Organizadores",
  },
  {
    keys: ["tornillo", "autoperforante", "fix ", "drywall", "tirafondo", "allen ", "prisionero", "espiga", "varilla roscada"],
    categoria: "Accesorios y Herramientas",
    grupo: "Tornillos",
  },
  {
    keys: ["clavo", "grampa", "grapa", "tachuela"],
    categoria: "Accesorios y Herramientas",
    grupo: "Clavos y Grampas",
  },
  {
    keys: ["bulon", "esparrago"],
    categoria: "Accesorios y Herramientas",
    grupo: "Bulones",
  },
  {
    keys: ["tuerca", "arandela", "tarugo", "broca anclaje", "piton", "cancamo", "gancho "],
    categoria: "Accesorios y Herramientas",
    grupo: "Tuercas y Arandelas",
  },
  {
    keys: ["remache"],
    categoria: "Accesorios y Herramientas",
    grupo: "Remaches",
  },
  {
    keys: ["bisagra", "corredera", "reten puerta", "cierrapuerta"],
    categoria: "Accesorios y Herramientas",
    grupo: "Bisagras",
  },
  {
    keys: ["cerradura", "candado", "picaporte", "manijon", "pasador", "cerrojo", "cilindro", "llave "],
    categoria: "Accesorios y Herramientas",
    grupo: "Cerrajería",
  },
  {
    keys: ["resorte"],
    categoria: "Accesorios y Herramientas",
    grupo: "Resortes",
  },
  {
    keys: ["rueda", "rodamiento", "ruleman", "garrucha", "roldana", "polea"],
    categoria: "Accesorios y Herramientas",
    grupo: "Ruedas",
  },
  {
    keys: ["soporte", "mensula", "anclaje", "escuadra soporte", "riel "],
    categoria: "Accesorios y Herramientas",
    grupo: "Soportes y Anclajes",
  },
  {
    keys: ["limpia mano", "limpiador", "detergente", "desengrasante", "trapo", "cepillo limpieza", "escoba", "secador"],
    categoria: "Accesorios y Herramientas",
    grupo: "Limpieza",
  },
  {
    keys: [
      "repuesto",
      "rep ",
      "engranaje",
      "inducido",
      "carbon ",
      "carbones",
      "rotor",
      "estator",
      "interruptor repuesto",
      "biela",
      "piston",
      "aro piston",
    ],
    categoria: "Accesorios y Herramientas",
    grupo: "Repuestos",
  },
  {
    keys: ["juego ", "jgo ", "kit ", "set "],
    categoria: "Accesorios y Herramientas",
    grupo: "Juegos y Kits",
  },
];

/**
 * Normaliza un texto a minúsculas sin tildes ni puntuación, rodeado de espacios
 * para hacer coincidir límites de inicio de palabra sin falsos positivos internos.
 */
export function normalizeForMatch(text: string): string {
  const cleaned = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return cleaned ? ` ${cleaned} ` : " ";
}

const COMPILED_RULES: CompiledRule[] = CLASSIFICATION_RULES.map((rule) => ({
  categoria: rule.categoria,
  grupo: rule.grupo,
  patterns: rule.keys.map((rawKey) => ({
    value: normalizeForMatch(rawKey).trim(),
    exactWord: rawKey.endsWith(" "),
  })),
}));

/**
 * Determina si un valor de categoría o grupo falta, es inválido o numérico
 * (los productos con dígitos en categoría o grupo quedan ocultos en el catálogo).
 */
export function needsClassification(value: string | null | undefined): boolean {
  if (value == null) return true;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-") return true;
  return /[0-9]/.test(trimmed);
}

function pluralizeSpanishWord(word: string): string {
  const clean = word.toLowerCase().trim();
  if (!clean) return "Herramientas y Accesorios";
  const capitalized = clean.charAt(0).toUpperCase() + clean.slice(1);
  if (clean.endsWith("s")) return capitalized;
  if (clean.endsWith("z")) return `${capitalized.slice(0, -1)}ces`;
  if (/[aeiouáéíóú]$/.test(clean)) return `${capitalized}s`;
  if (/[rlndj]$/.test(clean)) return `${capitalized}es`;
  return `${capitalized}s`;
}

function inferFallbackGroup(nombre: string): string {
  const tokens = nombre
    .toLowerCase()
    .replace(/[^a-záéíóúüñ\s]+/gi, " ")
    .trim()
    .split(/\s+/);

  for (const token of tokens) {
    const plain = token
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (plain.length >= 3 && !IGNORED_FALLBACK_WORDS.has(plain)) {
      return pluralizeSpanishWord(token);
    }
  }

  return "Herramientas y Accesorios";
}

/**
 * Clasifica un producto a partir de su nombre en una de las 7 categorías oficiales
 * y un grupo genérico en plural.
 */
export function classifyProduct(nombre: string): ProductClassification {
  const norm = normalizeForMatch(nombre ?? "");

  if (norm !== " ") {
    for (const rule of COMPILED_RULES) {
      for (const pattern of rule.patterns) {
        const needle = pattern.exactWord ? ` ${pattern.value} ` : ` ${pattern.value}`;
        if (norm.includes(needle)) {
          return {
            categoria: rule.categoria,
            grupo: rule.grupo,
          };
        }
      }
    }
  }

  return {
    categoria: "Accesorios y Herramientas",
    grupo: inferFallbackGroup(nombre ?? ""),
  };
}

/**
 * Completa automáticamente categoría y/o grupo si faltan o contienen números,
 * preservando cualquier clasificación válida preexistente.
 */
export function ensureProductClassified(item: {
  nombre?: string | null;
  categoria?: string | null;
  grupo?: string | null;
}): { categoria: string; grupo: string } {
  const catNeeds = needsClassification(item.categoria);
  const grpNeeds = needsClassification(item.grupo);

  if (!catNeeds && !grpNeeds) {
    return {
      categoria: normalizeCategoryName(item.categoria) ?? item.categoria!.trim(),
      grupo: item.grupo!.trim(),
    };
  }

  const inferred = classifyProduct(item.nombre ?? "");
  return {
    categoria: catNeeds
      ? inferred.categoria
      : (normalizeCategoryName(item.categoria) ?? item.categoria!.trim()),
    grupo: grpNeeds ? inferred.grupo : item.grupo!.trim(),
  };
}
