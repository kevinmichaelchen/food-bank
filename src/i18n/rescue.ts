// Display only. Never use translated values as storage, filter or ranking keys.
export const rescue = {
  draftLanguage: { en: "Draft language", es: "Idioma del borrador" },
  switchPrompt: {
    en: "Keep your edits in the original language when switching?",
    es: "¿Desea conservar los cambios en el idioma original al cambiar de idioma?",
  },
  keepSwitch: { en: "Keep and switch", es: "Conservar y cambiar" },
  discardSwitch: { en: "Discard and switch", es: "Descartar y cambiar" },
  cancel: { en: "Cancel", es: "Cancelar" },
  stale: {
    en: "The quantity or date changed. Check your edits against the new details.",
    es: "Cambió la cantidad o la fecha. Revise los cambios con los datos nuevos.",
  },
  keep: { en: "Keep reviewed edits", es: "Conservar cambios revisados" },
  replace: { en: "Use new template", es: "Usar plantilla nueva" },
  discard: {
    en: "Discard unsaved message edits?",
    es: "¿Descartar los cambios sin guardar de los mensajes?",
  },
  unused: {
    en: "Approval saves only the selected messages. Discard other unsaved edits?",
    es: "Solo se guardarán los mensajes seleccionados al aprobar. ¿Descartar los demás cambios sin guardar?",
  },
  invalidDraft: {
    en: "Check the message for missing or invalid text.",
    es: "Revise si falta texto o hay texto no válido en el mensaje.",
  },
  missing: {
    en: "Check these details missing from the draft",
    es: "Revise estos datos que faltan en el borrador",
  },
  spanishReview: {
    en: "Have a Spanish reader review the draft before approval.",
    es: "Pida a una persona que lea español que revise el borrador antes de aprobarlo.",
  },
  missingTime: {
    en: "Confirm missing schedule details before approval.",
    es: "Confirme los datos faltantes del horario antes de aprobar.",
  },
  morningRescue: { en: "Morning rescue", es: "Rescate de alimentos de la mañana" },
  snapshot: {
    en: "Fri, Dec 11, 2026 · 6:30 AM inventory",
    es: "Vie., 11 de dic. de 2026 · Inventario de las 6:30 AM",
  },
  morningList: { en: "Morning list", es: "Lista de la mañana" },
  suggestedOffer: { en: "Suggested offer", es: "Oferta sugerida" },
  earliestPlaceable: {
    en: "earliest date this agency can receive",
    es: "fecha más próxima que esta organización puede recibir",
  },
  verifyLabel: { en: "verify label", es: "verifique la etiqueta" },
  suggestionDetails: { en: "Why this, and what to check", es: "Por qué y qué revisar" },
  suggestionRule: {
    en: "The top-ranked eligible agency for this food, and only the cases from the earliest date it can receive. You review, split or change it. Nothing is sent.",
    es: "La organización elegible mejor clasificada para este alimento y solo las cajas de la fecha más próxima que puede recibir. Usted revisa, divide o cambia la oferta. No se envía nada.",
  },
  splitInstead: { en: "Or split across agencies", es: "O dividir entre organizaciones" },
  openStaffChecks: { en: "Open staff checks", es: "Abrir revisión del personal" },
  clearSearch: { en: "Clear search", es: "Borrar búsqueda" },
  gridNote: {
    en: "Ranked by label date, then estimate. Open a food to see eligible agencies and a suggested offer.",
    es: "Ordenados por fecha de etiqueta y luego por estimación. Abra un alimento para ver las organizaciones elegibles y una oferta sugerida.",
  },
  urgencyToday: { en: "Today", es: "Hoy" },
  urgencySoon: { en: "Soon", es: "Pronto" },
  urgencyLater: { en: "Later", es: "Más adelante" },
  urgencyCheck: { en: "Staff check", es: "Revisión del personal" },
  suggestedFirst: { en: "Start here", es: "Empiece aquí" },
  cardSuggest: { en: "Suggest offer", es: "Sugerir oferta" },
  cardDetails: { en: "View details", es: "Ver detalles" },
  cardCheck: { en: "Check dates", es: "Revisar fechas" },
  backToFoods: { en: "Back to all foods", es: "Volver a todos los alimentos" },
  aiSuggest: {
    en: "Ask Claude to word the question",
    es: "Pedir a Claude una pregunta",
  },
  aiLoading: { en: "Asking Claude…", es: "Consultando a Claude…" },
  aiHeading: { en: "Suggested wording", es: "Redacción sugerida" },
  aiSource: {
    en: "Claude chose the question's wording from fixed phrases. The offer details and reply instructions come from the template. Review before sending.",
    es: "Claude eligió la redacción de la pregunta entre frases fijas. Los datos de la oferta y las instrucciones de respuesta vienen de la plantilla. Revise el borrador antes de enviarlo.",
  },
  aiUse: { en: "Use this suggestion", es: "Usar esta sugerencia" },
  aiKeep: { en: "Keep my draft", es: "Conservar mi borrador" },
  aiUsed: {
    en: "Using Claude's suggested wording.",
    es: "Se usa la redacción sugerida por Claude.",
  },
  aiRestore: { en: "Restore my draft", es: "Restaurar mi borrador" },
  aiFailed: {
    en: "No suggestion came back. Your draft is unchanged.",
    es: "No llegó ninguna sugerencia. Su borrador no cambió.",
  },
  aiRetry: { en: "Try again", es: "Intentar de nuevo" },
  openOffers: { en: "Open offers", es: "Ofertas abiertas" },
  awaitingReply: { en: "Awaiting reply", es: "En espera de respuesta" },
  arrangeTransport: { en: "Arrange transport", es: "Coordinar transporte" },
  onPullSheet: { en: "On pull sheet", es: "En la lista de preparación" },
  declined: { en: "Declined", es: "Rechazada" },
  foodPriority: { en: "Food priority", es: "Prioridad de los alimentos" },
  selectFood: { en: "Select food", es: "Seleccionar alimento" },
  priorityUrgent: { en: "Today & soon", es: "Hoy y próximos días" },
  priorityToday: { en: "Today", es: "Hoy" },
  prioritySoon: { en: "Soon", es: "Próximos días" },
  priorityCheck: { en: "Staff checks", es: "Revisión del personal" },
  priorityLater: { en: "Later", es: "Más adelante" },
  priorityAll: { en: "All foods", es: "Todos los alimentos" },
  unknownDate: { en: "Unknown date", es: "Fecha desconocida" },
  dateUnknown: { en: "Date unknown", es: "Se desconoce la fecha" },
  pastEstimate: { en: "Past estimate", es: "Ya pasó la fecha estimada" },
  estimatedToday: { en: "Estimated today", es: "Fecha estimada para hoy" },
  estimateTodayShort: { en: "Est. today", es: "Est. para hoy" },
  estimateTomorrowShort: { en: "Est. tomorrow", es: "Est. para mañana" },
  labelToday: { en: "Label today", es: "Fecha de la etiqueta para hoy" },
  labelTomorrow: { en: "Label tomorrow", es: "Fecha de la etiqueta para mañana" },
  noBasis: {
    en: "No label or estimate · staff review",
    es: "Sin etiqueta ni estimación · requiere revisión del personal",
  },
  invalidLabel: {
    en: "Unrecognized label date · staff review",
    es: "Fecha de la etiqueta no reconocida · requiere revisión del personal",
  },
  categoryEstimate: {
    en: "Category estimate · verify label",
    es: "Estimación por categoría · verifique la etiqueta",
  },
  checkDates: { en: "Check dates", es: "Revisar fechas" },
  casesLabel: { en: "cases", es: "cajas" },
  toCheck: { en: "to check", es: "por revisar" },
  staffReview: { en: "Staff review", es: "Revisión del personal" },
  checkAllLabels: {
    en: "Dates estimated. Check labels. ",
    es: "Fechas estimadas. Revise las etiquetas. ",
  },
  reviewRequired: {
    en: "Staff review required before offering these cases.",
    es: "El personal debe revisar estas cajas antes de ofrecerlas.",
  },
  noCandidates: {
    en: "No further candidates in the two-day calendar. Check other distribution plans with Programs.",
    es: "No hay más organizaciones candidatas en el calendario de dos días. Consulte otros planes de distribución con el equipo de Programas.",
  },
  noMatchingFoods: {
    en: "No matching foods. Try another food or priority.",
    es: "No se encontraron alimentos. Pruebe con otro alimento u otra prioridad.",
  },
  townFilters: { en: "Town filters", es: "Filtros por localidad" },
  mapButton: { en: "Map", es: "Mapa" },
  filterByTown: { en: "Filter by town", es: "Filtrar por localidad" },
  closeDialog: { en: "Close", es: "Cerrar" },
  clearTownFilter: { en: "Clear town filter", es: "Quitar filtro de localidad" },
  thisFilter: { en: "this filter", es: "este filtro" },
  rankingQuestion: { en: "How are these ranked?", es: "¿Cómo se establece el orden?" },
  rankingExplanation: {
    en: "Matching storage and a scheduled distribution, then today first, same-day interest, later times and households. Verify capacity and transport with each agency.",
    es: "Se requiere almacenamiento adecuado y una distribución programada. Se da prioridad a las distribuciones de hoy, al interés en ofertas para el mismo día, a las distribuciones con horarios más tardíos y a un mayor número de hogares. Verifique la capacidad y el transporte con cada organización asociada.",
  },
  freezerListed: { en: "Freezer listed", es: "Cuenta con congelador según el registro" },
  coolerListed: { en: "Cooler listed", es: "Cuenta con refrigerador según el registro" },
  dryListed: {
    en: "Dry storage listed",
    es: "Cuenta con almacenamiento en seco según el registro",
  },
  marketSpace: {
    en: "Confirm space at the market drop.",
    es: "Confirme que haya espacio en el punto de entrega del mercado móvil.",
  },
  nextDay: {
    en: "Confirm next-day availability.",
    es: "Confirme la disponibilidad para el día siguiente.",
  },
  sameDayInterest: { en: "Same-day interest", es: "Interés en ofertas para el mismo día" },
  callFirst: { en: "Call first.", es: "Llame primero." },
  sameDayUnknown: {
    en: "Same-day availability unknown. Ask first.",
    es: "Se desconoce la disponibilidad para el mismo día. Pregunte primero.",
  },
  dockPickup: {
    en: "Usually picks up at the dock. Confirm pickup time.",
    es: "Suele recoger en el muelle de carga. Confirme la hora de recogida.",
  },
  noDeliverySheet: {
    en: "No matching delivery sheet. Arrange transport.",
    es: "No hay una hoja de entrega que coincida. Coordine el transporte.",
  },
  messageTransportation: {
    en: "Message for Transportation",
    es: "Mensaje para el equipo de Transporte",
  },
  verifyOffers: {
    en: "I checked stock against open orders, dates and condition, quantities and recipients.",
    es: "Revisé las existencias contra los pedidos abiertos, las fechas y el estado de los productos, las cantidades y los destinatarios.",
  },
  backToAgencies: { en: "Back to agencies", es: "Volver a las organizaciones asociadas" },
  localOnly: {
    en: "Saved on this device only. Nothing is sent.",
    es: "Se guarda solo en este dispositivo. No se envía nada.",
  },
  copyApproved: { en: "Copy approved message", es: "Copiar mensaje aprobado" },
  sendManually: {
    en: "Send it yourself. Record only a reply you received.",
    es: "Envíelo usted mismo. Registre solo una respuesta que haya recibido.",
  },
  partnerReply: { en: "Partner reply", es: "Respuesta de la organización asociada" },
  casesAccepted: { en: "Cases accepted", es: "Cajas aceptadas" },
  declineHelp: {
    en: "Enter 0 for a decline. Unaccepted cases return to the list.",
    es: "Ingrese 0 si se rechazó la oferta. Las cajas no aceptadas vuelven a la lista.",
  },
  recordDecline: { en: "Record decline", es: "Registrar rechazo" },
  recordReply: { en: "Record reply", es: "Registrar respuesta" },
  confirmedTransport: { en: "Confirmed transport", es: "Transporte confirmado" },
  transportPlaceholder: {
    en: "Method, meeting point and time",
    es: "Medio de transporte, punto de encuentro y hora",
  },
  verifyRelease: {
    en: "I confirmed transport, receiving space and the final quantity.",
    es: "Confirmé el transporte, el espacio para recibir los alimentos y la cantidad final.",
  },
  addToSheet: { en: "Add to pull sheet", es: "Agregar a la lista de preparación" },
  viewSheet: { en: "View pull sheet", es: "Ver lista de preparación" },
  casesReleased: {
    en: "Cases released. Select another distribution from the morning list.",
    es: "Las cajas vuelven a estar disponibles. Seleccione otra distribución de la lista de la mañana.",
  },
  noOffers: { en: "No offers yet", es: "Aún no hay ofertas" },
  chooseFood: { en: "Choose a food", es: "Elegir un alimento" },
  warehouseSheet: { en: "Warehouse pull sheet", es: "Lista de preparación del almacén" },
  printSheet: { en: "Print sheet", es: "Imprimir lista" },
  sheetSnapshot: {
    en: "Dec 11, 2026 · 6:30 AM inventory · Synthetic training data",
    es: "11 de dic. de 2026 · Inventario de las 6:30 AM · Datos ficticios para capacitación",
  },
  sheetInstructions: {
    en: "Pull confirmed quantities only. Check the pallet ID and condition before release.",
    es: "Prepare solo las cantidades confirmadas. Verifique el ID y el estado de la tarima antes de autorizar la salida.",
  },
  sheetSignoff: {
    en: "□ Pulled      □ Released      Initials __________     Time __________",
    es: "□ Preparado      □ Salida autorizada      Iniciales __________     Hora __________",
  },
  readOnly: {
    en: "Read only. Saved offers are unavailable, so counts may be out of date. Check browser storage or reset the demo.",
    es: "Solo lectura. Las ofertas guardadas no están disponibles y las cantidades podrían estar desactualizadas. Revise el almacenamiento del navegador o restablezca la demostración.",
  },
  footer: {
    en: "Synthetic data · Example photos · Saved on this device",
    es: "Datos ficticios · Fotos de ejemplo · Guardado en este dispositivo",
  },
  resetDemo: { en: "Reset demo", es: "Restablecer demostración" },
  offersChanged: {
    en: "Offers changed in another tab. Review the latest records.",
    es: "Las ofertas cambiaron en otra pestaña. Revise los registros más recientes.",
  },
  copied: { en: "Copied. Nothing sent.", es: "Mensaje copiado. No se envió nada." },
  confirmReset: {
    en: "Delete all rescue offers and pull sheets saved on this device?",
    es: "¿Eliminar todas las ofertas de rescate y listas de preparación guardadas en este dispositivo?",
  },
  saveFailed: { en: "Could not save this offer.", es: "No se pudo guardar esta oferta." },
  demoReset: { en: "Demo reset.", es: "Se restableció la demostración." },
  sheetAdded: {
    en: "Added to warehouse pull sheet.",
    es: "Se agregó a la lista de preparación del almacén.",
  },
  replyRecorded: { en: "Reply recorded.", es: "Se registró la respuesta." },
  copyUnavailable: {
    en: "Copy unavailable. Select the message text to copy it.",
    es: "No se pudo copiar. Seleccione el texto del mensaje para copiarlo.",
  },
  chooseCount: {
    en: "Choose a case count for at least one agency.",
    es: "Indique cuántas cajas ofrecer a por lo menos una organización asociada.",
  },
  chooseOnce: {
    en: "Choose each eligible agency once.",
    es: "Seleccione cada organización asociada elegible una sola vez.",
  },
  positiveCases: {
    en: "Use a positive whole number of cases.",
    es: "Ingrese un número entero de cajas mayor que cero.",
  },
  verifyBatch: {
    en: "Staff must verify the product and approve the offers.",
    es: "El personal debe verificar el producto y aprobar las ofertas.",
  },
  reviewPallets: {
    en: "Review the selected pallets again.",
    es: "Vuelva a revisar las tarimas seleccionadas.",
  },
  reviewMessages: {
    en: "Review each offer message first.",
    es: "Revise primero el mensaje de cada oferta.",
  },
  verifyOffer: {
    en: "Staff must verify the product and approve the offer.",
    es: "El personal debe verificar el producto y aprobar la oferta.",
  },
  offerMissing: { en: "Offer not found.", es: "No se encontró la oferta." },
  alreadyRecorded: {
    en: "A reply has already been recorded.",
    es: "Ya se registró una respuesta.",
  },
  wholeCount: {
    en: "Record a whole case count from zero to the offered quantity.",
    es: "Ingrese un número entero de cajas entre cero y la cantidad ofrecida.",
  },
  beforePrinting: {
    en: "Confirm acceptance, transport and staff release before printing.",
    es: "Antes de imprimir, confirme la aceptación, el transporte y la autorización de salida por parte del personal.",
  },
  invalidQuantities: {
    en: "Invalid saved offer quantities.",
    es: "Las cantidades guardadas de la oferta no son válidas.",
  },
  eligiblePallets: {
    en: "Choose eligible pallets with enough cases for this distribution.",
    es: "Seleccione tarimas elegibles con suficientes cajas para esta distribución.",
  },
  oneFood: {
    en: "Choose one food and storage type per offer.",
    es: "Elija un solo alimento y un solo tipo de almacenamiento por oferta.",
  },
  inconsistentAllocation: {
    en: "Inconsistent saved allocation.",
    es: "La asignación guardada no coincide.",
  },
  alreadyOffered: {
    en: "This pallet has already been offered for that distribution.",
    es: "Ya se ofreció esta tarima para esa distribución.",
  },
  invalidFormat: {
    en: "Saved offers have an invalid format.",
    es: "El formato de las ofertas guardadas no es válido.",
  },
  unexpectedId: { en: "Unexpected offer ID.", es: "ID de oferta inesperado." },
  inconsistentState: {
    en: "Inconsistent offer state.",
    es: "El estado de la oferta es incoherente.",
  },
  dry: { en: "Dry", es: "Seco" },
  refrigerated: { en: "Refrigerated", es: "Refrigerado" },
  frozen: { en: "Frozen", es: "Congelado" },
  seniorHousing: { en: "Senior housing site", es: "Viviendas para adultos mayores" },
  mealSite: { en: "Meal site", es: "Comedor" },
  schoolPantry: { en: "School pantry", es: "Despensa escolar" },
  marketHost: { en: "Mobile market host", es: "Sede del mercado móvil" },
  shelter: { en: "Shelter or residential program", es: "Refugio o programa residencial" },
  communityPantry: { en: "Community pantry", es: "Despensa comunitaria" },
  churchPantry: { en: "Church pantry", es: "Despensa de iglesia" },
  deli: { en: "Deli / prepared", es: "Comidas preparadas" },
  produce: { en: "Produce", es: "Frutas y verduras" },
  frozenPrepared: { en: "Frozen prepared", es: "Comidas preparadas congeladas" },
  beverages: { en: "Beverages", es: "Bebidas" },
  protein: { en: "Meat / protein", es: "Carne / proteína" },
  dryGrocery: { en: "Dry grocery", es: "Abarrotes secos" },
  bakery: { en: "Bakery", es: "Panadería" },
  dairy: { en: "Dairy", es: "Lácteos" },
  mixed: { en: "Non-food / mixed goods", es: "Artículos no alimentarios / surtidos" },
  unsorted: { en: "Unsorted", es: "Sin clasificar" },
  cases: {
    en: (n: number) => `${n} ${n === 1 ? "case" : "cases"}`,
    es: (n: number) => `${n} ${n === 1 ? "caja" : "cajas"}`,
  },
  pallets: {
    en: (n: number) => `${n} ${n === 1 ? "pallet" : "pallets"}`,
    es: (n: number) => `${n} ${n === 1 ? "tarima" : "tarimas"}`,
  },
  availableSuffix: {
    en: (n: number) => ` ${n === 1 ? "case available" : "cases available"}`,
    es: (n: number) => ` ${n === 1 ? "caja disponible" : "cajas disponibles"}`,
  },
  agency: {
    en: (type: string, town: string) => `${type} in ${town}`,
    es: (type: string, town: string) => `${type} en ${town}`,
  },
  labelBasis: { en: (iso: string) => `Label · ${iso}`, es: (iso: string) => `Etiqueta · ${iso}` },
  labelDate: {
    en: (date: string) => `Label ${date}`,
    es: (date: string) => `Fecha de la etiqueta ${date}`,
  },
  sheetLabelToday: {
    en: (date: string) => `Label today · ${date}`,
    es: (date: string) => `Fecha de la etiqueta para hoy · ${date}`,
  },
  sheetLabelTomorrow: {
    en: (date: string) => `Label tomorrow · ${date}`,
    es: (date: string) => `Fecha de la etiqueta para mañana · ${date}`,
  },
  estimateDays: {
    en: (n: number) => `Est. ${n} ${n === 1 ? "day" : "days"}`,
    es: (n: number) => `Est. ${n} ${n === 1 ? "día" : "días"}`,
  },
  checkQuantity: {
    en: (quantity: string) => `${quantity} to check`,
    es: (quantity: string) => `${quantity} por revisar`,
  },
  compactCheck: { en: (n: number) => `Check ${n}`, es: (n: number) => `Revisar ${n}` },
  selectGroup: {
    en: (food: string, quantity: string) => `Select ${food} · ${quantity}`,
    es: (food: string, quantity: string) => `Seleccionar ${food} · ${quantity}`,
  },
  checkLabels: {
    en: (quantity: string) => `Check labels on ${quantity} with estimated dates. `,
    es: (quantity: string) => `Revise las etiquetas de las ${quantity} con fechas estimadas. `,
  },
  excluded: {
    en: (n: number) => `${n} ${n === 1 ? "case" : "cases"} excluded for date review.`,
    es: (n: number) =>
      `${n} ${n === 1 ? "caja excluida" : "cajas excluidas"} para revisar la fecha.`,
  },
  rackSummary: {
    en: (pallets: string) => `${pallets} · Dates and rack locations`,
    es: (pallets: string) => `${pallets} · Fechas y ubicaciones en los estantes`,
  },
  stockEquation: {
    en: (stock: string, ordered: string, held: number, remaining: number) =>
      `${stock} on hand − ${ordered} ordered${held ? " − " + held + " held" : ""} = ${remaining}`,
    es: (stock: string, ordered: string, held: number, remaining: number) =>
      `${stock} en existencia − ${ordered} en pedidos${held ? " − " + held + " en reserva" : ""} = ${remaining}`,
  },
  casesByAgency: {
    en: (n: number) => `Cases by agency (${n})`,
    es: (n: number) => `Cajas por organización asociada (${n})`,
  },
  clearTown: {
    en: (town: string) => `Clear town filter for ${town}`,
    es: (town: string) => `Quitar filtro de localidad para ${town}`,
  },
  households: {
    en: (n: string) => `~${n} households`,
    es: (n: string) => `~${n} ${Number(n) === 1 ? "hogar" : "hogares"}`,
  },
  upTo: {
    en: (n: number) => `Up to ${n} cases`,
    es: (n: number) => `Hasta ${n} ${n === 1 ? "caja" : "cajas"}`,
  },
  casesFor: {
    en: (name: string) => `Cases for ${name}`,
    es: (name: string) => `Cajas para ${name}`,
  },
  allocated: {
    en: (n: number) => `${n} allocated`,
    es: (n: number) => `${n} ${n === 1 ? "asignada" : "asignadas"}`,
  },
  over: { en: (n: number) => `${n} over`, es: (n: number) => `${n} de más` },
  left: {
    en: (n: number) => `${n} left`,
    es: (n: number) => `${n} ${n === 1 ? "restante" : "restantes"}`,
  },
  outside: {
    en: (n: number, town: string) => `${n} outside ${town}`,
    es: (n: number, town: string) => `${n} fuera de ${town}`,
  },
  reviewOffers: {
    en: (n: number) => `Review ${n > 1 ? n + " offers" : "offer"}`,
    es: (n: number) => `Revisar ${n > 1 ? n + " ofertas" : "oferta"}`,
  },
  approveOffers: {
    en: (n: number) => `Approve ${n > 1 ? n + " offers" : "offer"}`,
    es: (n: number) => `Aprobar ${n > 1 ? n + " ofertas" : "oferta"}`,
  },
  alreadyHeld: {
    en: (quantity: string) => `${quantity} already set aside for this event.`,
    es: (quantity: string) => `Cantidad ya apartada para este evento · ${quantity}.`,
  },
  messagePartner: {
    en: (id: string) => `Message for ${id}`,
    es: (id: string) => `Mensaje para ${id}`,
  },
  offered: {
    en: (n: number) => `${n} ${n === 1 ? "case" : "cases"} offered`,
    es: (n: number) => `${n} ${n === 1 ? "caja ofrecida" : "cajas ofrecidas"}`,
  },
  accepted: {
    en: (n: number) => `${n} ${n === 1 ? "case" : "cases"} accepted`,
    es: (n: number) => `${n} ${n === 1 ? "caja aceptada" : "cajas aceptadas"}`,
  },
  confirmed: {
    en: (n: number, transport: string) =>
      `${n} ${n === 1 ? "case" : "cases"} confirmed · ${transport}`,
    es: (n: number, transport: string) =>
      `${n} ${n === 1 ? "caja confirmada" : "cajas confirmadas"} · ${transport}`,
  },
  inspectOffer: {
    en: (food: string, agency: string, quantity: string) =>
      `Inspect offer for ${food} · ${agency} · ${quantity}`,
    es: (food: string, agency: string, quantity: string) =>
      `Revisar oferta de ${food} · ${agency} · ${quantity}`,
  },
  sheetTransport: {
    en: (transport: string) => `Transport · ${transport}`,
    es: (transport: string) => `Transporte · ${transport}`,
  },
  suggestHeadline: {
    en: (cases: string, food: string, agency: string, id: string, when: string) =>
      `Offer ${cases} of ${food} to ${agency} (${id}) for ${when}`,
    es: (cases: string, food: string, agency: string, id: string, when: string) =>
      `Ofrezca ${cases} de ${food} a ${agency} (${id}) para el ${when}`,
  },
  suggestWhen: {
    en: (date: string, time: string) => (time ? `${date}, ${time}` : date),
    es: (date: string, time: string) => (time ? `${date}, ${time}` : date),
  },
  suggestLeft: {
    en: (left: number, agencies: number) =>
      `Still open: ${left} more ${left === 1 ? "case" : "cases"} of this food, ${agencies} other eligible ${agencies === 1 ? "agency" : "agencies"}.`,
    es: (left: number, agencies: number) =>
      `Aún disponibles: ${left} ${left === 1 ? "caja más" : "cajas más"} de este alimento, ${agencies} ${agencies === 1 ? "organización elegible más" : "organizaciones elegibles más"}.`,
  },
  foodsHeading: {
    en: (n: number) => `Foods to place (${n})`,
    es: (n: number) => `Alimentos por ubicar (${n})`,
  },
  statCases: {
    en: (n: number) => (n === 1 ? "case free" : "cases free"),
    es: (n: number) => (n === 1 ? "caja libre" : "cajas libres"),
  },
  statReview: {
    en: (n: number) => (n === 1 ? "case to check" : "cases to check"),
    es: (n: number) => (n === 1 ? "caja por revisar" : "cajas por revisar"),
  },
  statPallets: {
    en: (n: number) => (n === 1 ? "pallet" : "pallets"),
    es: (n: number) => (n === 1 ? "tarima" : "tarimas"),
  },
  statAgencies: {
    en: (n: number) => (n === 1 ? "eligible agency" : "eligible agencies"),
    es: (n: number) => (n === 1 ? "organización elegible" : "organizaciones elegibles"),
  },
  cardAction: {
    en: (action: string, food: string) => `${action}: ${food}`,
    es: (action: string, food: string) => `${action}: ${food}`,
  },
  capacityNote: {
    en: (kind: "cold" | "dry" | "", pallets: string) =>
      (kind
        ? `Listed ${kind} storage: ${pallets} ${pallets === "1" ? "pallet" : "pallets"}. `
        : "") + "The case count is free stock, not what the agency can hold. Confirm space.",
    es: (kind: "cold" | "dry" | "", pallets: string) =>
      (kind
        ? `Almacenamiento ${kind === "cold" ? "en frío" : "seco"} registrado: ${pallets} ${pallets === "1" ? "tarima" : "tarimas"}. `
        : "") +
      "La cantidad de cajas es el inventario libre, no lo que la organización puede guardar. Confirme el espacio.",
  },
  offersCount: { en: (n: number) => `Offers (${n})`, es: (n: number) => `Ofertas (${n})` },
  sheetCount: {
    en: (n: number) => `Pull sheet (${n})`,
    es: (n: number) => `Lista de preparación (${n})`,
  },
  transportCount: {
    en: (n: number) => `Arrange transport (${n})`,
    es: (n: number) => `Coordinar transporte (${n})`,
  },
  replyCount: {
    en: (n: number) => `Awaiting reply (${n})`,
    es: (n: number) => `En espera de respuesta (${n})`,
  },
  approvedLocally: {
    en: (n: number) =>
      `${n > 1 ? n + " offers approved" : "Offer approved"} locally. Nothing sent or updated in inventory.`,
    es: (n: number) =>
      `${n > 1 ? n + " ofertas aprobadas" : "Oferta aprobada"} en este dispositivo. No se envió nada ni se actualizó el inventario.`,
  },
  plannedDrop: {
    en: (time: string) => `Planned drop ${time}. Confirm additional room with Transportation.`,
    es: (time: string) =>
      `Entrega prevista para las ${time}. Confirme con el equipo de Transporte si hay espacio adicional.`,
  },
  deliveryWindow: {
    en: (window: string, driverNote: boolean) =>
      `Sheet window ${window}.${driverNote ? " Driver note on file." : ""} Confirm arrival before distribution and room on truck.`,
    es: (window: string, driverNote: boolean) =>
      `Horario según la hoja de entrega ${window}.${driverNote ? " Hay una nota del conductor." : ""} Confirme que el camión llegue antes de la distribución y tenga espacio.`,
  },
  insufficientCases: {
    en: (id: string) => `Not enough cases for ${id} by its distribution date.`,
    es: (id: string) => `No hay suficientes cajas para ${id} para la fecha de su distribución.`,
  },
} as const;
