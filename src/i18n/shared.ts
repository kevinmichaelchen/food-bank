import { catalog, day } from "./language.ts";

type Opening = {
  due: number;
  total: number;
  labeled: boolean;
  today: boolean;
  partnerType: string; // already localized, without an article
  town: string;
};

export const shared = catalog({
  brand: { en: "pantree", es: "pantree" },
  exportLabel: { en: "Export", es: "Exportar" },
  holdsLabel: { en: "holds", es: "retenciones" },
  shortcuts: { en: "Shortcuts", es: "Atajos" },
  keyboardShortcuts: { en: "Keyboard shortcuts", es: "Atajos de teclado" },
  foodDescription: {
    en: "One item or category: stock, partner requests, offers and where it could go.",
    es: "Existencias, solicitudes, ofertas y posibles destinos de un artículo o categoría.",
  },
  foodIntro: {
    en: "This page reads the bundled sample exports in the browser. If it stays empty, search in",
    es: "Esta página lee los datos de ejemplo en el navegador. Si queda vacía, busque en",
  },
  or: { en: "or", es: "o" },
  language: { en: "Language", es: "Idioma" },
  theme: { en: "Theme", es: "Tema" },
  themeSystem: { en: "System", es: "Sistema" },
  themeLight: { en: "Light", es: "Claro" },
  themeDark: { en: "Dark", es: "Oscuro" },
  menu: { en: "Menu", es: "Menú" },
  main: { en: "Main", es: "Principal" },
  home: { en: "Home", es: "Inicio" },
  foodRescue: { en: "Food rescue", es: "Rescate de alimentos" },
  partnerOrders: { en: "Partner orders", es: "Pedidos de organizaciones" },
  replay: { en: "Replay", es: "Simular pedido" },
  replayOrder: { en: "Replay an order", es: "Simular un pedido" },
  food: { en: "Food", es: "Alimentos" },
  skipContent: { en: "Skip to content", es: "Saltar al contenido" },
  skipDesks: { en: "Skip to desks", es: "Saltar a las áreas de trabajo" },
  sampleDate: {
    en: (iso: string) => "Sample data · " + day("en", iso),
    es: (iso: string) => "Datos de ejemplo · " + day("es", iso),
  },
  signOut: { en: "Sign out", es: "Cerrar sesión" },
  signOutFailed: {
    en: "Sign out failed. Try again",
    es: "No se pudo cerrar la sesión. Inténtelo de nuevo",
  },
  signIn: { en: "Sign in", es: "Iniciar sesión" },
  loginNote: {
    en: "Demo account for the synthetic sample. No real MCFB records.",
    es: "Cuenta de demostración con datos simulados. No contiene registros reales de MCFB.",
  },
  needsScript: {
    en: "Signing in needs JavaScript.",
    es: "Para iniciar sesión se necesita JavaScript.",
  },
  password: { en: "Password", es: "Contraseña" },
  enterPassword: { en: "Enter the password.", es: "Ingrese la contraseña." },
  wrongPassword: { en: "That password didn't match.", es: "La contraseña es incorrecta." },
  signInFailed: {
    en: "Sign-in failed. Try again.",
    es: "No se pudo iniciar sesión. Inténtelo de nuevo.",
  },
  serverUnreachable: {
    en: "Can't reach the server. Try again.",
    es: "No se pudo conectar con el servidor. Inténtelo de nuevo.",
  },
  desks: { en: "Desks", es: "Áreas de trabajo" },
  homeDescription: {
    en: "Choose a desk: food rescue for Sourcing and Operations, partner orders for Programs.",
    es: "Elija un área de trabajo. Abastecimiento y Operaciones gestiona el rescate de alimentos y Programas gestiona los pedidos de las organizaciones.",
  },
  attention: { en: "What needs attention?", es: "¿Qué requiere atención?" },
  rescueFallback: {
    en: "Find a pantry for food nearing its date and print a pull sheet.",
    es: "Busque una despensa para los alimentos cuya fecha se acerca e imprima la lista de preparación.",
  },
  ordersFallback: {
    en: "Check order changes and draft an update for the pantry.",
    es: "Revise los cambios en los pedidos y redacte un aviso para la despensa.",
  },
  synthetic: { en: "Synthetic data · Nothing is sent.", es: "Datos simulados · No se envía nada." },
  builtBy: { en: "Built by", es: "Creado por" },
  profileOn: {
    en: (name: string, site: string) => `${name} on ${site}`,
    es: (name: string, site: string) => `${name} en ${site}`,
  },
  sourceOnGitHub: { en: "Source on GitHub", es: "Código fuente en GitHub" },
  morning: {
    en: "Review the morning food list.",
    es: "Revise la lista de alimentos de la mañana.",
  },
  // The linked product name is a separate node before this suffix.
  opening: {
    en: (o: Opening) =>
      ` · ${o.due} of ${o.total} ${o.total === 1 ? "case" : "cases"} ${o.labeled ? "labeled" : "estimated for"} ${o.today ? "today" : "soon"}. Check with the ${o.partnerType} in ${o.town}.`,
    es: (o: Opening) =>
      ` · ${o.due} de ${o.total} ${o.total === 1 ? "caja" : "cajas"} con fecha ${o.labeled ? "en la etiqueta" : "estimada"} ${o.today ? "para hoy" : "para los próximos días"}. Consulte con la organización en ${o.town} (${o.partnerType}).`,
  },
  transport: {
    en: (n: number, pending: number) =>
      `Arrange transport for ${n} accepted ${n === 1 ? "offer" : "offers"}.` +
      (pending ? ` ${pending} awaiting reply.` : ""),
    es: (n: number, pending: number) =>
      `Organice el transporte para ${n} ${n === 1 ? "oferta aceptada" : "ofertas aceptadas"}.` +
      (pending ? ` ${pending} sin respuesta.` : ""),
  },
  followUp: {
    en: (n: number) => `Follow up on ${n} ${n === 1 ? "offer" : "offers"} awaiting a reply.`,
    es: (n: number) => `Dé seguimiento a ${n} ${n === 1 ? "oferta" : "ofertas"} sin respuesta.`,
  },
  pullSheet: {
    en: (n: number) => `Review the warehouse pull sheet for ${n} ${n === 1 ? "offer" : "offers"}.`,
    es: (n: number) =>
      `Revise la lista de preparación del almacén para ${n} ${n === 1 ? "oferta" : "ofertas"}.`,
  },
  remainingCases: {
    en: "Review the remaining cases and choose another partner.",
    es: "Revise las cajas restantes y elija otra organización.",
  },
  onHold: {
    en: (n: number, task: string) => `${n} ${n === 1 ? "order" : "orders"} on hold. ${task}.`,
    es: (n: number, task: string) =>
      `${n} ${n === 1 ? "pedido retenido" : "pedidos retenidos"}. ${task}.`,
  },
  awaitingSchedule: {
    en: (n: number) =>
      `Check the driver sheet for ${n} ${n === 1 ? "order" : "orders"} awaiting a schedule.`,
    es: (n: number) =>
      `Revise la hoja del conductor para ${n} ${n === 1 ? "pedido" : "pedidos"} sin horario asignado.`,
  },
  ready: {
    en: (n: number) => `${n} ${n === 1 ? "order" : "orders"} ready for approval.`,
    es: (n: number) => `${n} ${n === 1 ? "pedido listo" : "pedidos listos"} para aprobación.`,
  },
  noReview: { en: "No orders need review.", es: "No hay pedidos pendientes de revisión." },
  notFound: { en: "Not found", es: "No se encontró el recurso" },
  missingOrder: { en: "Missing order or revision", es: "Falta el pedido o la versión" },
  staleSnapshot: {
    en: "Snapshot changed. Refresh and review again.",
    es: "Los datos cambiaron. Actualice la página y vuelva a revisarlos.",
  },
  resolveHolds: {
    en: "Resolve all holds in the source and re-export.",
    es: "Resuelva todas las retenciones en el sistema de origen y vuelva a exportar los datos.",
  },
  invalidExport: {
    en: "Waiting for a complete, valid export. Refresh shortly.",
    es: "Se espera una exportación completa y válida. Actualice la página en unos momentos.",
  },
  reviewUnavailable: { en: "Review unavailable", es: "La revisión no está disponible" },
  signInRequired: {
    en: "Sign in again to continue.",
    es: "Vuelva a iniciar sesión para continuar.",
  },
  forbidden: { en: "Request denied.", es: "Solicitud denegada." },
  retry: {
    en: "Something went wrong. Retry shortly.",
    es: "Ocurrió un error. Inténtelo de nuevo en unos momentos.",
  },
  retrying: {
    en: "Can’t reach the server. Retrying every 5 seconds…",
    es: "No se pudo conectar con el servidor. Se reintentará cada 5 segundos…",
  },
  network: {
    en: "Can’t reach the server. Check your connection, then retry.",
    es: "No se pudo conectar con el servidor. Revise su conexión y vuelva a intentarlo.",
  },
  timeout: {
    en: (seconds: number) =>
      `The server didn’t answer in ${seconds} seconds. Check your connection, then retry.`,
    es: (seconds: number) =>
      `El servidor no respondió en ${seconds} segundos. Revise su conexión y vuelva a intentarlo.`,
  },
  ordersFailed: {
    en: (status: number) => `Orders didn’t load (error ${status}). Retry shortly.`,
    es: (status: number) =>
      `No se pudieron cargar los pedidos (error ${status}). Inténtelo de nuevo en unos momentos.`,
  },
} as const);
