import { catalog } from "./language.ts";
const pair = <E extends string, S extends string>(en: E, es: S) => ({ en, es }) as const;
const units =
  (one: string, many = one + "s") =>
  (n: number) =>
    n + " " + (n === 1 ? one : many);
const cases = units("case"),
  cajas = units("caja"),
  orders = units("order"),
  pedidos = units("pedido"),
  agencies = units("agency", "agencies"),
  orgs = units("organización asociada", "organizaciones asociadas"),
  codes = units("item code"),
  codigos = units("código de artículo", "códigos de artículo");
const geometry = pair(
  "The dashed line marks Montgomery County. The 2026 Census outlines include cities and four census-designated places (Pinehurst, Richards, Spring and The Woodlands). Porter uses a USGS town point. No agency addresses are shown.",
  "La línea discontinua marca el condado de Montgomery. Los límites del Censo de 2026 incluyen ciudades y cuatro lugares designados por el censo (Pinehurst, Richards, Spring y The Woodlands). Para Porter se usa un punto del USGS. No se muestran direcciones de las organizaciones asociadas.",
);
export const discovery = catalog({
  delivery: pair("Delivery", "Entrega"),
  pickup: pair("Pickup", "Recogida"),
  retailRescue: pair("Retail rescue", "Rescate de tiendas"),
  purchased: pair("Purchased", "Compra"),
  surplus: pair("Distribution center surplus", "Excedente del centro de distribución"),
  cooperative: pair("Produce co-op", "Cooperativa de frutas y verduras"),
  drive: pair("Food drive", "Colecta de alimentos"),
  food: pair("Food", "Alimentos"),
  allFood: pair("All food", "Todos los alimentos"),
  sampleDay: {
    en: (day: string) => "Sample day " + day,
    es: (day: string) => "Día de muestra " + day,
  },
  chooseCategory: pair("Choose a category", "Elija una categoría"),
  categoryNotFound: pair("Category not found", "No se encontró la categoría"),
  unknownCategory: {
    en: (value: string) => "No export uses the category “" + value + "”.",
    es: (value: string) => "Ningún archivo exportado usa la categoría “" + value + "”.",
  },
  itemNotFound: pair("Item not found", "No se encontró el artículo"),
  unknownItem: {
    en: (code: string) => "No sample export lists item code “" + code + "”.",
    es: (code: string) =>
      "El código de artículo “" + code + "” no aparece en los archivos de muestra.",
  },
  scrollableTable: pair("Scrollable table", "Tabla con desplazamiento"),
  caseCount: { en: cases, es: cajas },
  orderCount: { en: orders, es: pedidos },
  agencyCount: { en: agencies, es: orgs },
  itemCodeCount: { en: codes, es: codigos },
  offerCount: { en: units("offer"), es: units("oferta") },
  palletCount: { en: units("pallet"), es: units("tarima") },
  quantity: {
    en: (n: number, blank: number) =>
      cases(n) + (blank ? " · " + units("line")(blank) + " blank (not yet recorded)" : ""),
    es: (n: number, blank: number) =>
      cajas(n) + (blank ? " · " + units("línea")(blank) + " en blanco (sin registrar)" : ""),
  },
  pending: pair(
    "Offered · waiting for the partner",
    "Oferta hecha · en espera de la respuesta de la organización asociada",
  ),
  acceptedStatus: pair(
    "Partner accepted · transport not confirmed",
    "La organización asociada aceptó · transporte sin confirmar",
  ),
  ready: pair(
    "Transport confirmed · on the warehouse sheet",
    "Transporte confirmado · en la hoja del almacén",
  ),
  declined: pair("Declined", "Rechazada"),
  categorySource: pair(
    "Categories from the Available Food List and the pallet export, Dec 11.",
    "Categorías de la lista de alimentos disponibles y del archivo de tarimas del 11 de diciembre.",
  ),
  order: pair("Order", "Pedido"),
  agency: pair("Agency", "Organización asociada"),
  requested: pair("Requested", "Fecha solicitada"),
  exportStatus: pair("Export status", "Estado en el archivo"),
  ordered: pair("Ordered", "Cajas pedidas"),
  released: pair("Released", "Cajas liberadas"),
  picked: pair("Picked", "Cajas preparadas"),
  lineResult: pair("Line result", "Resultado de la línea"),
  reviewOrder: {
    en: (id: string) => "Review " + id + " in Partner orders",
    es: (id: string) => "Revisar " + id + " en Pedidos de organizaciones asociadas",
  },
  destination: {
    en: (id: string, type: string, town: string) => id + " · " + type + " in " + town,
    es: (id: string, type: string, town: string) => id + " · " + type + " en " + town,
  },
  reachable: {
    en: (n: number) => cases(n) + " free that can reach this date",
    es: (n: number) =>
      cajas(n) +
      (n === 1 ? " disponible que puede llegar" : " disponibles que pueden llegar") +
      " para esta fecha",
  },
  itemOrders: {
    en: (n: number) => orders(n) + " of this item",
    es: (n: number) => pedidos(n) + " de este artículo",
  },
  partnerItemOrders: {
    en: (id: string, n: number, name: string) => id + "'s " + orders(n) + " of " + name,
    es: (id: string, n: number, name: string) => pedidos(n) + " de " + name + " para " + id,
  },
  where: pair("Where it could go", "Posibles destinos"),
  eligibleSummary: {
    en: (n: number) =>
      agencies(n) +
      (n === 1 ? " has" : " have") +
      " a Dec 11–12 distribution and listed storage that fit this food, in Food rescue’s order. Staff confirm space, timing and the food-safety call.",
    es: (n: number) =>
      orgs(n) +
      (n === 1 ? " tiene" : " tienen") +
      " una distribución el 11 o 12 de diciembre y almacenamiento registrado adecuado para este alimento. Se sigue el orden de Rescate de alimentos. El personal confirma el espacio y el horario y decide si el alimento es seguro.",
  },
  offerRescue: pair("Offer in Food rescue", "Ofrecer en Rescate de alimentos"),
  offerNamed: {
    en: (name: string) => "Offer " + name + " in Food rescue",
    es: (name: string) => "Ofrecer " + name + " en Rescate de alimentos",
  },
  showMore: {
    en: (n: number) => "Show " + units("more agency", "more agencies")(n),
    es: (n: number) => "Mostrar " + orgs(n) + " más",
  },
  noEligible: pair(
    "No agency in the Dec 11–12 calendar has the listed storage and timing for the free cases. Check the calendar or hold the food.",
    "Ninguna organización asociada del calendario del 11 y 12 de diciembre tiene el almacenamiento y el horario indicados para las cajas disponibles. Revise el calendario o retenga los alimentos.",
  ),
  noUsable: pair(
    "No free pallet cases with a usable date. Nothing to offer from this export.",
    "No hay cajas disponibles en tarimas con una fecha que se pueda usar. No hay nada que ofrecer en este archivo.",
  ),
  reviewDates: {
    en: (n: number) =>
      cases(n) +
      " have no usable date or a past date. A staff member checks the label before offering.",
    es: (n: number) =>
      cajas(n) +
      " sin fecha utilizable o con fecha pasada. El personal revisa la etiqueta antes de hacer una oferta.",
  },
  destinationSource: pair(
    "Same rules as Food rescue: pallet export, partner storage list and distribution calendar (cancelled rows dropped). Offers recorded in this browser are subtracted.",
    "Se aplican las reglas de Rescate de alimentos con el archivo de tarimas, la lista de almacenamiento de las organizaciones asociadas y el calendario de distribución sin las filas canceladas. Se restan las ofertas registradas en este navegador.",
  ),
  supply: pair("Now: stock and open requests", "Existencias actuales y solicitudes abiertas"),
  availableList: pair("Available Food List", "Lista de alimentos disponibles"),
  listedCases: {
    en: (n: number, limit: string) =>
      cases(n) + " listed" + (limit ? " · limit " + limit + " per agency" : ""),
    es: (n: number, limit: string) =>
      cajas(n) +
      " en la lista" +
      (limit ? " · límite de " + limit + " por organización asociada" : ""),
  },
  notListed: pair("Not listed on Dec 11", "No aparece en la lista del 11 de diciembre"),
  palletsOnHand: pair("Pallets on hand", "Tarimas en existencia"),
  onOpenOrders: pair("On open orders", "En pedidos abiertos"),
  freeAfterOffers: pair(
    "Free after this browser's offers",
    "Disponibles tras descontar las ofertas de este navegador",
  ),
  remaining: {
    en: (n: number, total: number) => n + " of " + cases(total) + " free",
    es: (n: number, total: number) =>
      n + " de " + cajas(total) + (n === 1 ? " disponible" : " disponibles"),
  },
  palletCaption: pair(
    "Pallets with free cases, soonest first",
    "Tarimas con cajas disponibles, por fecha más próxima",
  ),
  palletRack: pair("Pallet · rack", "Tarima · estante"),
  dateBasis: pair("Date basis", "Origen de la fecha"),
  priority: pair("Priority", "Prioridad"),
  free: pair("Free", "Disponibles"),
  notOffered: pair("Not offered", "Sin ofrecer"),
  daysFrom: {
    en: (n: number) => units("day")(n) + " from Dec 11",
    es: (n: number) => units("día")(n) + " desde el 11 de diciembre",
  },
  todayTomorrow: pair("Today or tomorrow", "Hoy o mañana"),
  withinThree: pair("Within 3 days", "En 3 días o menos"),
  dateReview: pair("Date needs staff review", "El personal debe revisar la fecha"),
  later: pair("Later", "Más adelante"),
  requestsHeading: pair(
    "Partner requests for Dec 11 or later",
    "Solicitudes de organizaciones asociadas para el 11 de diciembre o después",
  ),
  requests: {
    en: (n: number, a: number) =>
      orders(n) +
      " from " +
      agencies(a) +
      " include this item. A request is what a partner ordered, not a measure of need.",
    es: (n: number, a: number) =>
      pedidos(n) +
      " de " +
      orgs(a) +
      (n === 1 ? " incluye" : " incluyen") +
      " este artículo. La solicitud indica lo que se pidió y no mide la necesidad.",
  },
  openLines: pair(
    "Open partner order lines",
    "Líneas de pedidos abiertos de organizaciones asociadas",
  ),
  noCurrent: pair(
    "No order in the export requests this item for Dec 11 or later.",
    "Ningún pedido del archivo solicita este artículo para el 11 de diciembre o después.",
  ),
  supplySource: pair(
    "p3_available_food_list.csv, p1_inventory_on_hand.csv (cases_on_hand − cases_on_open_orders) and p3_orders.csv with p3_order_lines.csv.",
    "p3_available_food_list.csv, p1_inventory_on_hand.csv (cases_on_hand − cases_on_open_orders) y p3_orders.csv con p3_order_lines.csv.",
  ),
  localOffers: pair("Offers recorded in this browser", "Ofertas registradas en este navegador"),
  locked: pair(
    "Saved offers on this device don't match the exports. Open Food rescue to review them.",
    "Las ofertas guardadas en este dispositivo no coinciden con los archivos exportados. Abra Rescate de alimentos para revisarlas.",
  ),
  acceptanceNote: pair(
    "Accepted means the partner said yes. Nothing here confirms the food arrived; the exports carry no delivery receipt.",
    "Una oferta aceptada indica que la organización asociada dijo que sí. Aquí no se confirma la llegada de los alimentos. Los archivos no incluyen comprobantes de entrega.",
  ),
  offersCaption: pair("Offers for this item", "Ofertas de este artículo"),
  offer: pair("Offer", "Oferta"),
  agencyDistribution: pair("Agency · distribution", "Organización asociada · distribución"),
  status: pair("Status", "Estado"),
  offered: pair("Offered", "Cajas ofrecidas"),
  accepted: pair("Accepted", "Cajas aceptadas"),
  held: pair("Held on pallets", "Cajas reservadas en tarimas"),
  noOffers: pair(
    "No offers for this item recorded in this browser.",
    "No hay ofertas de este artículo registradas en este navegador.",
  ),
  offersSource: pair(
    "Read from this browser's Food rescue records. Not shared between devices.",
    "Datos de Rescate de alimentos guardados en este navegador. No se comparten entre dispositivos.",
  ),
  history: pair(
    "History: orders requested before Dec 11",
    "Historial de pedidos solicitados para antes del 11 de diciembre",
  ),
  historySummary: {
    en: (n: number, a: number, status: string) =>
      orders(n) + " from " + agencies(a) + " · export status " + status + ".",
    es: (n: number, a: number, status: string) =>
      pedidos(n) + " de " + orgs(a) + " · estado en el archivo " + status + ".",
  },
  stops: {
    en: (n: number, p: number) =>
      orders(n) +
      " had a driver-sheet stop and " +
      units("was a pickup", "were pickups")(p) +
      ". A sheet row is a scheduled stop, not proof of delivery, and the pack doesn't define “Confirmed”.",
    es: (n: number, p: number) =>
      pedidos(n) +
      (n === 1 ? " tenía" : " tenían") +
      " una parada en la hoja del conductor y " +
      p +
      (p === 1 ? " era" : " eran") +
      " para recoger. Cada fila indica una parada programada, sin comprobar la entrega. Los datos de muestra no definen “Confirmed”.",
  },
  changedLines: pair("Lines the warehouse changed", "Líneas modificadas por el almacén"),
  noChanges: pair(
    "No line was reduced, removed, short or added for this item.",
    "No se redujeron, eliminaron ni agregaron líneas de este artículo y no hubo faltantes.",
  ),
  noHistory: pair(
    "No order in the Dec 2–10 export includes this item.",
    "Ningún pedido del archivo del 2 al 10 de diciembre incluye este artículo.",
  ),
  historySource: pair(
    "p3_orders.csv, p3_order_lines.csv and p3_delivery_sheets.csv (Delivery rows).",
    "p3_orders.csv, p3_order_lines.csv y p3_delivery_sheets.csv (filas de tipo Delivery).",
  ),
  itemSummary: {
    en: (soon: number, a: number, open: number) =>
      (soon
        ? cases(soon) + " free within 3 days of Dec 11 by label or estimate. "
        : "No free cases within 3 days. ") +
      (a ? agencies(a) + " could take it. " : "") +
      (open
        ? cases(open) + " requested on orders for Dec 11 or later."
        : "No open requests in the export."),
    es: (soon: number, a: number, open: number) =>
      (soon
        ? cajas(soon) +
          (soon === 1 ? " disponible" : " disponibles") +
          " con fecha de etiqueta o estimada dentro de los 3 días a partir del 11 de diciembre. "
        : "No hay cajas disponibles en los próximos 3 días. ") +
      (a ? orgs(a) + (a === 1 ? " podría" : " podrían") + " recibir este artículo. " : "") +
      (open
        ? cajas(open) +
          (open === 1 ? " solicitada" : " solicitadas") +
          " en pedidos para el 11 de diciembre o después."
        : "No hay solicitudes abiertas en el archivo."),
  },
  openRescue: pair("Open in Food rescue", "Abrir en Rescate de alimentos"),
  openOrders: pair("Open in Partner orders", "Abrir en Pedidos de organizaciones asociadas"),
  categorySummary: {
    en: (n: number, soon: number, open: number) =>
      codes(n) +
      " · " +
      cases(soon) +
      " free within 3 days · " +
      cases(open) +
      " requested for Dec 11 or later.",
    es: (n: number, soon: number, open: number) =>
      codigos(n) +
      " · " +
      cajas(soon) +
      (soon === 1 ? " disponible" : " disponibles") +
      " en 3 días o menos · " +
      cajas(open) +
      (open === 1 ? " solicitada" : " solicitadas") +
      " para el 11 de diciembre o después.",
  },
  itemsHeading: pair("Items, soonest decision first", "Artículos en orden de urgencia"),
  itemsCaption: pair(
    "Ranked by free cases within 3 days, then open requests",
    "Por cajas disponibles en 3 días o menos y luego por solicitudes abiertas",
  ),
  item: pair("Item", "Artículo"),
  listed: pair("Listed", "En la lista"),
  freeOnPallets: pair("Free on pallets", "Disponibles en tarimas"),
  openRequests: pair("Open requests", "Solicitudes abiertas"),
  pickedBefore: pair("Picked before Dec 11", "Preparadas antes del 11 de diciembre"),
  eligibleAgencies: pair(
    "Eligible agencies",
    "Organizaciones asociadas que cumplen los requisitos",
  ),
  itemsSource: pair(
    "Listed: Available Food List. Free: pallet export less open orders and this browser's offers. Requests and picks: order lines by requested date (Dec 11 is the sample day).",
    "Las cantidades de la lista provienen de la lista de alimentos disponibles. A las existencias en tarimas se les restan los pedidos abiertos y las ofertas de este navegador. Las solicitudes y las cajas preparadas se cuentan por fecha solicitada en las líneas de pedido (el día de muestra es el 11 de diciembre).",
  ),
  noLabel: pair(
    "No label or estimate · staff review",
    "Sin etiqueta ni estimación · revisión del personal",
  ),
  labelDate: {
    en: (date: string) => "Label · " + date,
    es: (date: string) => "Etiqueta · " + date,
  },
  invalidLabel: pair(
    "Unrecognized label date · staff review",
    "Fecha de etiqueta no reconocida · revisión del personal",
  ),
  estimated: pair(
    "Category estimate · verify label",
    "Estimación por categoría · verifique la etiqueta",
  ),
  searchOrders: pair("Search orders", "Buscar pedidos"),
  searchFood: pair("Search food or pallet", "Buscar alimentos o tarimas"),
  searchAllOrders: pair("Search all orders", "Buscar en todos los pedidos"),
  searchAllFoods: pair("Search all foods", "Buscar en todos los alimentos"),
  localSearch: pair(
    "This search is local only. Use a single line of up to 2,048 characters to share it.",
    "Esta búsqueda solo está disponible aquí. Para compartirla, use una sola línea de hasta 2,048 caracteres.",
  ),
  operatorTerms: {
    en: (op: "AND" | "OR") => "Put a search term on each side of " + op + ".",
    es: (op: "AND" | "OR") => "Escriba un término de búsqueda a cada lado de " + op + ".",
  },
  closeQuote: {
    en: (field: string) => "Close the quote after " + field + ":",
    es: (field: string) => "Cierre las comillas después de " + field + ":",
  },
  quoteSpace: pair(
    "Add a space after the closing quote.",
    "Agregue un espacio después de las comillas de cierre.",
  ),
  unknownFilter: {
    en: (field: string) => "Unknown filter “" + field + "”.",
    es: (field: string) => "Filtro desconocido “" + field + "”.",
  },
  addValue: {
    en: (field: string) => "Add a value after " + field + ":",
    es: (field: string) => "Agregue un valor después de " + field + ":",
  },
  unlisted: {
    en: (value: string, field: string) => "“" + value + "” isn’t a listed " + field + ".",
    es: (value: string, field: string) =>
      "“" + value + "” no figura en la lista del filtro " + field + ".",
  },
  urgent: pair("Today & soon", "Hoy y próximos días"),
  today: pair("Today", "Hoy"),
  soon: pair("Soon", "Próximos días"),
  check: pair("Staff checks", "Revisión del personal"),
  allFoods: pair("All foods", "Todos los alimentos"),
  foodPriority: pair("Food priority", "Prioridad de los alimentos"),
  selectFood: pair("Select food", "Seleccionar alimento"),
  category: pair("Category", "Categoría"),
  storage: pair("Storage", "Almacenamiento"),
  dateOnLabel: pair("Date on label", "Fecha en la etiqueta"),
  source: pair("Source", "Origen"),
  palletId: pair("Pallet ID", "ID de tarima"),
  agencyTown: pair("Agency town", "Localidad de la organización asociada"),
  town: pair("Town", "Localidad"),
  mode: pair("Mode", "Modalidad"),
  agencyIdType: pair("Agency ID or type", "ID o tipo de organización asociada"),
  dateRequested: pair("Date requested", "Fecha solicitada"),
  orderNumber: pair("Order number", "Número de pedido"),
  orderQueue: pair("Order queue", "Lista de pedidos"),
  onHold: pair("On hold", "En espera de revisión"),
  awaitingSchedule: pair("Awaiting schedule", "Pendiente de horario"),
  readyToApprove: pair("Ready to approve", "Listos para aprobar"),
  approved: pair("Approved", "Aprobados"),
  allOrders: pair("All orders", "Todos los pedidos"),
  changedItems: pair("Changed items", "Productos con cambios"),
  searchScope: { en: (q: string) => "Search · " + q, es: (q: string) => "Búsqueda · " + q },
  mapSources: pair("Map sources and limits", "Fuentes y limitaciones del mapa"),
  county: pair("County line", "Límite del condado"),
  geometry,
  orderMapLimits: pair(
    "Orders are grouped by the agency directory’s town. " + geometry.en,
    "Los pedidos se agrupan por la localidad que figura en el directorio de organizaciones asociadas. " +
      geometry.es,
  ),
  partnerMapLimits: pair(
    "Each agency counts once, in the agency directory’s town, however many events or lots it matches. " +
      geometry.en,
    "Cada organización asociada se cuenta una sola vez en la localidad del directorio, independientemente de cuántos eventos o lotes coincidan. " +
      geometry.es,
  ),
  filterOrders: pair(
    "Filter orders by agency town",
    "Filtrar pedidos por localidad de la organización asociada",
  ),
  filterEligible: pair(
    "Filter eligible agencies by town",
    "Filtrar por localidad las organizaciones asociadas que cumplen los requisitos",
  ),
  orderMapSummary: {
    en: (scope: string, n: number, all: boolean) => scope + " · " + (all ? n : orders(n)),
    es: (scope: string, n: number, all: boolean) => scope + " · " + (all ? n : pedidos(n)),
  },
  partnerMapSummary: {
    en: (n: number, town: string) =>
      "Eligible · " + agencies(n) + (town ? " · showing " + town : ""),
    es: (n: number, town: string) =>
      "Cumplen los requisitos · " + orgs(n) + (town ? " · se muestra " + town : ""),
  },
  townLabel: {
    en: (town: string, unit: string) => town + ", " + unit,
    es: (town: string, unit: string) => town + ", " + unit,
  },
  unmapped: {
    en: (unit: string) => unit + " without a mapped town.",
    es: (unit: string) => unit + " sin localidad en el mapa.",
  },
  clearQuery: pair("Clear search query", "Borrar búsqueda"),
  suggestions: pair("Suggestions", "Sugerencias"),
  unknownDate: pair("Unknown date", "Fecha desconocida"),
  pastEstimate: pair("Past estimate", "Fecha estimada pasada"),
  estimateToday: pair("Est. today", "Est. hoy"),
  estimateTomorrow: pair("Est. tomorrow", "Est. mañana"),
  estimateDays: {
    en: (n: number) => "Est. " + n + " days",
    es: (n: number) => "Est. " + n + " días",
  },
  labelToday: pair("Label today", "Etiqueta de hoy"),
  labelTomorrow: pair("Label tomorrow", "Etiqueta de mañana"),
  shortLabel: { en: (date: string) => "Label " + date, es: (date: string) => "Etiqueta " + date },
  checkDates: pair("Check dates", "Revisar fechas"),
  staffReview: pair("Staff review", "Revisión del personal"),
  cases: pair("cases", "cajas"),
  toCheck: pair("to check", "por revisar"),
  compactPick: {
    en: (name: string, n: number, review: boolean) => (review ? "Check " : "") + n + " · " + name,
    es: (name: string, n: number, review: boolean) => (review ? "Revisar " : "") + n + " · " + name,
  },
  fullPick: {
    en: (name: string, n: number, review: boolean, p: number) =>
      name + " · " + cases(n) + (review ? " to check" : "") + " · " + units("pallet")(p),
    es: (name: string, n: number, review: boolean, p: number) =>
      name + " · " + cajas(n) + (review ? " por revisar" : "") + " · " + units("tarima")(p),
  },
  selectNamed: {
    en: (name: string, n: number, review: boolean) =>
      "Select " + name + " · " + cases(n) + (review ? " to check" : ""),
    es: (name: string, n: number, review: boolean) =>
      "Seleccionar " + name + " · " + cajas(n) + (review ? " por revisar" : ""),
  },
  churchPantry: pair("Church pantry", "Despensa de iglesia"),
  communityPantry: pair("Community pantry", "Despensa comunitaria"),
  schoolPantry: pair("School pantry", "Despensa escolar"),
  seniorSite: pair("Senior housing site", "Viviendas para adultos mayores"),
  shelter: pair("Shelter or residential program", "Refugio o programa residencial"),
  mealSite: pair("Meal site", "Comedor"),
  marketHost: pair("Mobile market host", "Sede de mercado móvil"),
  dry: pair("Dry", "Seco"),
  frozen: pair("Frozen", "Congelado"),
  refrigerated: pair("Refrigerated", "Refrigerado"),
  produce: pair("Produce", "Frutas y verduras"),
  dairy: pair("Dairy", "Lácteos"),
  bakery: pair("Bakery", "Panadería"),
  deli: pair("Deli / prepared", "Comida preparada"),
  meat: pair("Meat / protein", "Carne / proteína"),
  preparedFrozen: pair("Frozen prepared", "Comida preparada congelada"),
  dryGrocery: pair("Dry grocery", "Abarrotes secos"),
  beverages: pair("Beverages", "Bebidas"),
  mixedGoods: pair("Non-food / mixed goods", "Artículos no alimentarios / variados"),
  unsorted: pair("Unsorted", "Sin clasificar"),
  producePallet: pair("Mixed produce pallet", "Tarima de frutas y verduras surtidas"),
  produceBox: pair("Mixed produce box", "Caja de frutas y verduras surtidas"),
  potatoes: pair("Russet potatoes", "Papas russet"),
  onions: pair("Yellow onions", "Cebollas amarillas"),
  apples: pair("Assorted apples", "Manzanas surtidas"),
  oranges: pair("Oranges (88 count)", "Naranjas (88 unidades)"),
  bananas: pair("Bananas", "Plátanos"),
  salad: pair("Bagged salad mix", "Mezcla de ensalada en bolsa"),
  cabbage: pair("Cabbage", "Repollo"),
  berries: pair(
    "Assorted berries in clamshells",
    "Frutos rojos surtidos en envases de tapa abatible",
  ),
  sweetPotatoes: pair("Sweet potatoes", "Camotes"),
  milkGallons: pair("Assorted milk, gallons", "Leche surtida en galones"),
  milkHalf: pair("Milk, half gallons", "Leche en medios galones"),
  yogurt: pair("Assorted yogurt", "Yogur surtido"),
  cheese: pair("Assorted shredded cheese", "Queso rallado surtido"),
  eggs: pair("Eggs", "Huevos"),
  tefapCheese: pair("TEFAP cheese loaves", "Bloques de queso TEFAP"),
  bread: pair("Assorted bread", "Pan surtido"),
  pastries: pair("Assorted pastries and sweets", "Pan dulce y dulces surtidos"),
  tortillas: pair("Assorted tortillas", "Tortillas surtidas"),
  meals: pair("Assorted deli meals", "Comidas preparadas surtidas"),
  sandwiches: pair(
    "Ready-to-eat sandwiches and salads",
    "Sándwiches y ensaladas listos para comer",
  ),
  protein: pair("Assorted frozen protein", "Proteínas congeladas surtidas"),
  chicken: pair("TEFAP chicken leg quarters", "Piernas de pollo con muslo TEFAP"),
  beef: pair("TEFAP ground beef rolls", "Rollos de carne molida de res TEFAP"),
  turkeys: pair("Whole frozen turkeys", "Pavos enteros congelados"),
  pork: pair("Frozen pork loin", "Lomo de cerdo congelado"),
  fish: pair("Frozen fish fillets", "Filetes de pescado congelados"),
  frozenMeals: pair("Assorted frozen meals", "Comidas congeladas surtidas"),
  frozenVegetables: pair("Assorted frozen vegetables", "Verduras congeladas surtidas"),
  rice: pair("Long-grain rice", "Arroz de grano largo"),
  tefapRice: pair("TEFAP rice", "Arroz TEFAP"),
  pinto: pair("Dried pinto beans", "Frijoles pintos secos"),
  blackBeans: pair("TEFAP canned black beans", "Frijoles negros enlatados TEFAP"),
  spaghetti: pair("Spaghetti", "Espagueti"),
  pasta: pair("Assorted pasta", "Pasta surtida"),
  peanutButter: pair("Peanut butter", "Crema de cacahuate"),
  cereal: pair("Assorted cereal", "Cereal surtido"),
  oats: pair("Quick oats", "Avena de cocción rápida"),
  vegetables: pair("Assorted canned vegetables", "Verduras enlatadas surtidas"),
  greenBeans: pair("TEFAP canned green beans", "Ejotes enlatados TEFAP"),
  fruit: pair("Assorted canned fruit", "Fruta enlatada surtida"),
  soup: pair("Assorted canned soup", "Sopas enlatadas surtidas"),
  tuna: pair("Canned tuna", "Atún enlatado"),
  retailGoods: pair("Assorted dry goods from retailers", "Productos secos surtidos de tiendas"),
  donations: pair("Assorted food drive donations", "Donaciones surtidas de colectas de alimentos"),
  macaroni: pair("Boxed macaroni and cheese", "Macarrones con queso en caja"),
  flour: pair("All-purpose flour", "Harina de uso general"),
  oil: pair("Cooking oil", "Aceite de cocina"),
  water: pair("Water, 24-pack", "Agua en paquete de 24"),
  juice: pair("Assorted juice", "Jugos surtidos"),
  goodsPallet: pair("Mixed goods pallet", "Tarima de productos variados"),
  diapers: pair("Assorted diapers", "Pañales surtidos"),
  hygiene: pair("Assorted hygiene items", "Artículos de higiene surtidos"),
  retailPallet: pair("Unsorted retail pallet", "Tarima de productos de tienda sin clasificar"),
  mealService: pair("Meal service", "Servicio de comidas"),
  mobileMarket: pair("Mobile market", "Mercado móvil"),
  pantryDay: pair("Pantry day", "Día de despensa"),
  schoolDay: pair("School pantry day", "Día de despensa escolar"),
  seniorDay: pair("Senior box day", "Día de entrega de cajas para adultos mayores"),
  availableSuffix: {
    en: (n: number) => (n === 1 ? " case available" : " cases available"),
    es: (n: number) => (n === 1 ? " caja disponible" : " cajas disponibles"),
  },
  allEstimates: pair("Dates estimated. Check labels. ", "Fechas estimadas. Revise las etiquetas. "),
  someEstimates: {
    en: (n: number) => "Check labels on " + cases(n) + " with estimated dates. ",
    es: (n: number) => "Revise las etiquetas de " + cajas(n) + " con fechas estimadas. ",
  },
  excludedDates: {
    en: (n: number) => cases(n) + " excluded for date review.",
    es: (n: number) =>
      cajas(n) + (n === 1 ? " excluida" : " excluidas") + " para revisar la fecha.",
  },
  rackSummary: {
    en: (n: number) => units("pallet")(n) + " · Dates and rack locations",
    es: (n: number) => units("tarima")(n) + " · Fechas y ubicaciones en estantes",
  },
  stockMath: {
    en: (hand: string, ordered: string, held: number, remaining: number) =>
      hand +
      " on hand − " +
      ordered +
      " ordered" +
      (held ? " − " + held + " held" : "") +
      " = " +
      remaining,
    es: (hand: string, ordered: string, held: number, remaining: number) =>
      hand +
      " en existencia − " +
      ordered +
      " en pedidos" +
      (held ? " − " + held + " en reserva" : "") +
      " = " +
      remaining,
  },
});
