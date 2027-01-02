// El menú de Ganadería. Lo leen Sistema Agro (que lo muestra) y Ganadería (que abre las pantallas).
const GAN_VERSION = 23;
// sm: también la ve quien tiene «Ganadería, sin márgenes»
const NAV = [
  // n14 -- lo que llega del campo
  { section: 'Novedades del campo', items: [
    { k: 'novedades',      label: 'Novedades' },
    { sm: 1, k: 'hacienda_lotes', label: 'Dónde está la hacienda' },
    { sm: 1, k: 'calendario_vet', label: 'Calendario veterinario' },
    { sm: 1, k: 'silo_picado',    label: 'Silo de picado' },
    { sm: 1, k: 'lluvias',        label: 'Lluvias' },
    { sm: 1, k: 'notas_campo',    label: 'Trabajos y notas' },
  ]},
  { section: 'Cría', items: [
    { k: 'dashboard',            label: 'Dashboard' },
    { label: 'Alimentación y veterinaria', hijos: [
      { sm: 1, k: 'dashboard_costos', set: ['_ciTipo', 'Alimentación'], label: 'Alimentación' },
      { sm: 1, k: 'dashboard_costos', set: ['_ciTipo', 'Veterinaria'],  label: 'Veterinaria' },
    ]},
    { k: 'cesiones_cria',        label: 'Cesiones a Recría' },
    { sm: 1, k: 'indices_reproduccion', label: 'Índices de reproducción' },
    { sm: 1, k: 'costo_iatf',           label: 'Costo IATF' },
    { sm: 1, k: 'estado_vientres',       label: 'Estado de Vientres' },
    { sm: 1, k: 'servicios',            label: 'Servicios' },
    { sm: 1, k: 'tactos',               label: 'Tactos' },
    { sm: 1, k: 'abortos',              label: 'Abortos' },
    { sm: 1, k: 'pariciones',           label: 'Pariciones' },
    { sm: 1, k: 'curva_nacimientos',    label: 'Curva de Nacimientos' },
    { sm: 1, k: 'mortandad_analisis',   label: 'Análisis de Mortandad' },
    { sm: 1, k: 'destetes',             label: 'Destetes' },
  ]},
  { section: 'Recría', items: [
    { k: 'recria_dashboard', label: 'Dashboard' },
    { label: 'Costos', hijos: [
      { sm: 1, k: 'recria_dashboard_costos', set: ['_ciTipo', 'Alimentación'], label: 'Alimentación' },
      { sm: 1, k: 'recria_dashboard_costos', set: ['_ciTipo', 'Veterinaria'],  label: 'Veterinaria' },
    ]},
    { k: 'cesiones_cria',   label: 'Cesiones de Cría' },
    { k: 'cesiones_recria', label: 'Cesiones a Terminación' },
  ]},
  { section: 'Terminación', items: [
    { k: 'engorde',              label: 'Dashboard' },
    { sm: 1, k: 'engorde_pesadas',      label: 'Pesadas' },
    { label: 'Costos', hijos: [
      { sm: 1, k: 'engorde_costos', set: ['_ciTipo', 'Alimentación'], label: 'Alimentación' },
      { sm: 1, k: 'engorde_costos', set: ['_ciTipo', 'Veterinaria'],  label: 'Veterinaria' },
    ]},
    { k: 'engorde_comparacion',  label: 'Comparación' },
    { k: 'engorde_proyeccion',   label: 'Proyección de salidas' },
    { k: 'engorde_cierre',       label: 'Proyección de costos' },
    { k: 'engorde_historial',    label: 'Historial de lotes' },
  ]},
  // v6 -- menú por tema, como en Agricultura. "set" abre la pantalla en esa solapa
  { section: 'Hacienda', items: [
    { sm: 1, k: 'stock_hacienda',       label: 'Stock' },
    { sm: 1, k: 'movimientos',          label: 'Movimientos' },
    { sm: 1, k: 'pesadas',              label: 'Pesadas' },
    { sm: 1, k: 'cambio_caravana',      label: 'Cambio de caravana' },
    { sm: 1, k: 'mortandad',            label: 'Mortandad' },
    { k: 'compras_hacienda',     label: 'Compras' },
    { k: 'ventas',               label: 'Ventas' },
  ]},
  { section: 'Pastoreo', items: [
    { k: 'pastoreo', label: 'Costo por lote' },
  ]},
  { section: 'Alimentación y veterinaria', items: [
    { k: 'insumos', set: ['_insTab', 'cargar'],   label: 'Cargar insumos' },
    { sm: 1, k: 'insumos', set: ['_insTab', 'stock'],    label: 'Stock de insumos' },
    { k: 'insumos', set: ['_insTab', 'recuento'], label: 'Recuento físico' },
    { sm: 1, k: 'superficie_actividad', label: 'Hectáreas por actividad y EV' },
  ]},
  { section: 'Precios', items: [
    { sm: 1, k: 'insumos_precios',      label: 'Insumos' },
    { k: 'precios_valorizacion', label: 'Hacienda' },
    { k: 'cotizacion',           label: 'Dólar' },
  ]},
  { section: 'Resultados', items: [
    { k: 'margenbruto', set: ['mbTab', 'reporte'],    label: 'Reporte al directorio' },
    { k: 'margenbruto', set: ['mbTab', 'resultado'],  label: 'Margen bruto' },
    { k: 'margenbruto', set: ['mbTab', 'costos'],     label: 'Costos' },
    { k: 'margenbruto', set: ['mbTab', 'productivo'], label: 'Resultados productivos' },
    { k: 'margenbruto', set: ['mbTab', 'control'],    label: 'Control' },
    { k: 'ia',          label: 'Análisis IA' },
  ]},
  // n29
  { section: 'Rentabilidad', items: [
    { k: 'rentabilidad',  label: 'Cuánto rinde' },
    { k: 'rent_terneros', label: 'Destete o terminar' },
  ]},
  { section: 'Importar', items: [
    { k: 'manga',                label: 'Planilla de la balanza' },
    { k: 'importar_fielddata',   label: 'Fielddata' },
    { k: 'importar_facturas',    label: 'Facturas de veterinaria' },
  ]},
  { section: 'Configuración', items: [
    { k: 'abm', set: ['abmTab', 'campos'],      label: 'Campos' },
    { k: 'abm', set: ['abmTab', 'rodeos'],      label: 'Rodeos' },
    { k: 'abm', set: ['abmTab', 'corrales'],    label: 'Corrales' },
    { k: 'abm', set: ['abmTab', 'productos'],   label: 'Productos' },
    { k: 'abm', set: ['abmTab', 'compradores'], label: 'Compradores' },
    { k: 'campanas', label: 'Campañas' },
    { k: 'sueldos',  label: 'Sueldos' },
    { k: 'config',   label: 'Datos y respaldo' },
  ]},
];
