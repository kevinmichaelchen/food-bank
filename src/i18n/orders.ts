// Staff display only. Keep source values, drafts and query tokens separate.
export const orders = {
  // Review and navigation
  ordersTitle: {
    en: "Partner orders · pantree",
    es: "Pedidos de organizaciones asociadas · pantree",
  },
  replayTitle: { en: "Replay an order · pantree", es: "Simular un pedido · pantree" },
  onHold: { en: "On hold", es: "En espera de revisión" },
  awaitingSchedule: { en: "Awaiting schedule", es: "Pendiente de horario" },
  readyToApprove: { en: "Ready to approve", es: "Listos para aprobar" },
  approved: { en: "Approved", es: "Aprobados" },
  allOrders: { en: "All orders", es: "Todos los pedidos" },
  changedItems: { en: "Changed items", es: "Productos con cambios" },
  orderQueue: { en: "Order queue", es: "Lista de pedidos" },
  previousOrder: { en: "Previous order", es: "Pedido anterior" },
  nextOrder: { en: "Next order", es: "Pedido siguiente" },
  skipToReview: { en: "Skip to order review", es: "Ir a la revisión del pedido" },
  loadingOrders: { en: "Loading orders…", es: "Cargando pedidos…" },
  noMatches: { en: "No matching orders.", es: "No hay pedidos que coincidan." },
  emptyList: { en: "Nothing here right now.", es: "Por ahora no hay pedidos aquí." },
  noMatchingOrders: { en: "No matching orders", es: "No hay pedidos que coincidan" },
  emptyQueue: { en: "No orders in this queue", es: "No hay pedidos en esta lista" },
  showAll: { en: "Show all orders", es: "Mostrar todos los pedidos" },
  backToList: { en: "‹ List", es: "‹ Lista" },
  working: { en: "Working…", es: "Procesando…" },
  position: {
    en: (index: number, total: number): string => `${index} of ${total}`,
    es: (index: number, total: number): string => `${index} de ${total}`,
  },
  moved: {
    en: (id: string, group: string): string => `${id} moved to ${group}.`,
    es: (id: string, group: string): string => `${id} pasó a ${group}.`,
  },
  approvedNotice: {
    en: (id: string): string => `${id} approved.`,
    es: (id: string): string => `Se aprobó el pedido ${id}.`,
  },
  approvalScope: {
    en: "Recorded here only, not in Primarius.",
    es: "Se registra solo aquí. No se guarda en Primarius.",
  },
  approve: { en: "Approve", es: "Aprobar" },
  approvedHere: {
    en: "Approved here. Nothing else to do.",
    es: "Aprobado aquí. No hay más tareas pendientes.",
  },
  otherItems: { en: "Other items", es: "Otros productos" },
  items: { en: "Items", es: "Productos" },
  changedCount: {
    en: (count: number): string => `${count} changed`,
    es: (count: number): string => `${count} con cambios`,
  },
  footer: {
    en: "Synthetic orders · Example photos · Messages are never sent",
    es: "Pedidos ficticios · Fotos de ejemplo · Nunca se envían mensajes",
  },
  agencyTown: {
    en: (type: string, town: string): string => `${type} in ${town}`,
    es: (type: string, town: string): string => `${type} en ${town}`,
  },
  agencyFallback: {
    en: (id: string): string => `Agency ${id}`,
    es: (id: string): string => `Organización asociada ${id}`,
  },
  noteMatch: {
    en: (note: string): string => `Note · ${note}`,
    es: (note: string): string => `Nota · ${note}`,
  },
  orderDetails: { en: "Order details", es: "Detalles del pedido" },
  order: { en: "Order", es: "Pedido" },
  agencyId: { en: "Agency ID", es: "ID de la organización asociada" },
  fixSource: {
    en: "Fix in Primarius, then refresh the export to clear the hold.",
    es: "Corrija los datos en Primarius y actualice la exportación para quitar la retención.",
  },
  issue: { en: "Issue", es: "Problema" },
  issues: {
    en: (count: number): string => `${count} issues`,
    es: (count: number): string => `${count} problemas`,
  },
  asked: {
    en: (time: string): string => `${time} asked`,
    es: (time: string): string => `Hora solicitada: ${time}`,
  },
  windowLabel: {
    en: (time: string): string => `${time} window`,
    es: (time: string): string => `Horario: ${time}`,
  },
  partnerNote: { en: "Partner note", es: "Nota de la organización asociada" },
  aiSuggestion: {
    en: (label: string): string => `AI suggestion · ${label}`,
    es: (label: string): string => `Sugerencia de la IA · ${label}`,
  },
  unknown: { en: "Unknown", es: "Se desconoce" },
  seeNote: { en: "See note", es: "Ver nota" },
  added: { en: "added", es: "agregadas" },
  orderedStage: { en: "ordered", es: "pedidas" },
  releasedStage: { en: "released", es: "autorizadas" },
  pickedStage: { en: "picked", es: "preparadas" },
  addedFromNote: { en: "Added from note", es: "Se agregó según la nota" },
  removed: { en: "Removed", es: "Se quitó" },
  reduced: { en: "Reduced", es: "Se redujo" },
  increased: { en: "Increased", es: "Se aumentó" },
  removedRequested: {
    en: (cases: string): string => `Removed · ${cases} requested`,
    es: (cases: string): string => `Se quitó · Cantidad solicitada: ${cases}`,
  },
  reducedFrom: {
    en: (cases: string): string => `Reduced from ${cases}`,
    es: (cases: string): string => `Se redujo de ${cases}`,
  },
  increasedFrom: {
    en: (cases: string): string => `Increased from ${cases}`,
    es: (cases: string): string => `Se aumentó de ${cases}`,
  },
  unknownContents: { en: "Pallet contents unknown", es: "Se desconoce el contenido de la tarima" },
  limitExceeded: {
    en: (extra: number, limit: number): string => `${extra} above Dec 11 limit of ${limit}`,
    es: (extra: number, limit: number): string =>
      `${extra} por encima del límite de ${limit} del 11 de diciembre`,
  },
  limitComparison: {
    en: (requested: number, limit: number): string =>
      `${requested} cases requested · ${limit} in the Dec 11 catalog`,
    es: (requested: number, limit: number): string =>
      `Cajas solicitadas: ${requested} · Límite del catálogo del 11 de diciembre: ${limit}`,
  },
  limitAdvice: {
    en: "Check which limit applied when the order was placed. This alert alone won’t block approval.",
    es: "Verifique qué límite estaba vigente cuando se hizo el pedido. Esta alerta por sí sola no impide aprobarlo.",
  },
  limitAlert: {
    en: (requested: string, limit: string): string =>
      `Requested ${requested} · Dec 11 limit ${limit}. Verify applicable limit.`,
    es: (requested: string, limit: string): string =>
      `Cantidad solicitada: ${requested} · Límite del 11 de diciembre: ${limit}. Verifique qué límite corresponde.`,
  },

  // Singular case and individual order labels.
  addedSingle: { en: "added", es: "agregada" },
  orderedSingle: { en: "ordered", es: "pedida" },
  releasedSingle: { en: "released", es: "autorizada" },
  pickedSingle: { en: "picked", es: "preparada" },
  readyBadge: { en: "Ready to approve", es: "Listo para aprobar" },
  approvedBadge: { en: "Approved", es: "Aprobado" },

  // Holds
  verifyPallets: {
    en: "Verify frozen pallets with dispatch",
    es: "Confirme las tarimas de congelados con el equipo de despacho",
  },
  confirmDelivery: { en: "Confirm delivery time", es: "Confirme la hora de entrega" },
  confirmChange: { en: "Confirm the time change", es: "Confirme el cambio de hora" },
  waitingSheet: { en: "Waiting for the driver sheet", es: "En espera de la hoja del conductor" },
  confirmSpace: { en: "Confirm freezer space", es: "Confirme si hay espacio en el congelador" },
  checkData: { en: "Check order data", es: "Revise los datos del pedido" },
  partnerAsked: { en: "Partner asked for", es: "Hora que pidió la organización asociada" },
  driverWindow: { en: "Driver’s window", es: "Horario del conductor" },
  driverNote: { en: "Driver’s note", es: "Nota del conductor" },
  callNewTime: {
    en: "Call the partner to confirm the new time, then update the delivery schedule.",
    es: "Llame a la organización asociada para confirmar la nueva hora y actualice el horario de entrega.",
  },
  checkWindow: {
    en: "Ask the partner if the driver’s window works. If not, arrange a different route.",
    es: "Pregunte a la organización asociada si le sirve el horario del conductor. Si no le sirve, coordine otra ruta.",
  },
  alsoOutside: {
    en: "The requested time is also outside the driver’s window.",
    es: "La hora solicitada también queda fuera del horario del conductor.",
  },
  dispatchMismatch: {
    en: "Dispatch lists frozen pallets, but the order shows no frozen cases.",
    es: "Despacho indica que hay tarimas de congelados, pero el pedido no muestra cajas de congelados.",
  },
  autoRecheck: {
    en: "Rechecks when the delivery schedule is published.",
    es: "Se vuelve a revisar cuando se publica el horario de entrega.",
  },
  callSpace: {
    en: "Call the partner to confirm freezer space.",
    es: "Llame a la organización asociada para confirmar si hay espacio en el congelador.",
  },
  uncertainReason: {
    en: "Freezer instruction needs verification",
    es: "Hay que verificar la indicación sobre el congelador",
  },
  uncertainAction: {
    en: "Confirm storage and recheck before approval",
    es: "Confirme el espacio de almacenamiento y vuelva a revisar antes de aprobar",
  },
  noLines: { en: "order has no lines", es: "el pedido no tiene productos" },
  noItemCode: { en: "(no item code)", es: "(sin código de producto)" },
  missingStorage: {
    en: (item: string): string => `${item}: storage missing`,
    es: (item: string): string => `${item}: falta el tipo de almacenamiento`,
  },
  invalidQuantity: {
    en: (item: string, field: string, value: string): string =>
      `${item}: ${field} is not a whole number ("${value}")`,
    es: (item: string, field: string, value: string): string =>
      `${item}: ${field} no es un número entero ("${value}")`,
  },
  tallyLine: {
    en: (item: string, quantity: number, stage: string): string => `${item} ${quantity} ${stage}`,
    es: (item: string, quantity: number, stage: string): string => `${item} ${quantity} ${stage}`,
  },
  missingQuantity: {
    en: (item: string): string => `${item}: no picked, released or ordered quantity`,
    es: (item: string): string =>
      `${item}: faltan las cantidades preparadas, autorizadas y pedidas`,
  },
  beforePicking: {
    en: "Remove or swap frozen lines before picking; confirm with partner",
    es: "Quite o sustituya los productos congelados antes de preparar el pedido. Confirme con la organización asociada",
  },
  stopFrozen: {
    en: "Stop frozen lines before pick; confirm with partner",
    es: "Retenga los productos congelados antes de preparar el pedido. Confirme con la organización asociada",
  },
  checkHandoff: {
    en: "Check handoff status and confirm with partner",
    es: "Verifique si ya se entregó el pedido y confirme con la organización asociada",
  },
  checkPickup: {
    en: "Check whether pickup happened. If the order is still here, set frozen items aside and call the partner.",
    es: "Verifique si ya recogieron el pedido. Si sigue aquí, aparte los productos congelados y llame a la organización asociada.",
  },
  pickedDelivery: {
    en: "Frozen items already picked. Set them aside and call the partner before the truck leaves.",
    es: "Ya se prepararon los productos congelados. Apártelos y llame a la organización asociada antes de que salga el camión.",
  },
  reviewFrozen: {
    en: "Review frozen lines with partner before release",
    es: "Revise los productos congelados con la organización asociada antes de autorizar el pedido",
  },
  noOrderNumber: { en: "(no order_no)", es: "(sin order_no)" },
  missingData: {
    en: (id: string, reason: string): string => `${id}: ${reason}`,
    es: (id: string, reason: string): string => `${id}: ${reason}`,
  },
  missingAction: {
    en: "Hold for review; fill in missing data before deciding",
    es: "Retenga el pedido para revisión. Complete los datos antes de decidir",
  },
  unknownFrozen: {
    en: (why: string, problems: string): string =>
      `${why}, but frozen quantities can't be determined (${problems})`,
    es: (why: string, problems: string): string =>
      `${why}, pero no se puede determinar la cantidad de congelados (${problems})`,
  },
  dispatchFrozen: {
    en: (why: string): string => `${why}, but dispatch lists frozen pallets`,
    es: (why: string): string => `${why}, pero despacho indica que hay tarimas de congelados`,
  },
  verifyLoad: { en: "Verify the load with dispatch", es: "Verifique la carga con despacho" },
  modelConstraint: {
    en: "Partner has no freezer space (detected constraint)",
    es: "La organización asociada no tiene espacio en el congelador (restricción detectada)",
  },
  noSheetRow: {
    en: (id: string): string => `${id}: delivery order has no delivery sheet row yet`,
    es: (id: string): string =>
      `${id}: el pedido para entrega aún no figura en la hoja de entregas`,
  },
  scheduleAction: {
    en: "Hold; recheck once the delivery schedule is published",
    es: "Retenga el pedido y vuelva a revisar cuando se publique el horario de entrega",
  },
  wrongDelivery: {
    en: (id: string): string => `delivery row is for ${id}`,
    es: (id: string): string => `la fila de entrega corresponde a ${id}`,
  },
  invalidTime: {
    en: (time: string): string => `time partner chose is missing or malformed ("${time}")`,
    es: (time: string): string =>
      `falta la hora que eligió la organización asociada o el formato es incorrecto ("${time}")`,
  },
  invalidWindow: {
    en: (window: string): string => `driver window is missing or malformed ("${window}")`,
    es: (window: string): string =>
      `falta el horario del conductor o el formato es incorrecto ("${window}")`,
  },
  outsideWindow: {
    en: (time: string, window: string): string =>
      `Partner chose ${time} but driver window is ${window}`,
    es: (time: string, window: string): string =>
      `La organización asociada eligió ${time}, pero el horario del conductor es ${window}`,
  },
  outsideAction: {
    en: "Call partner to confirm a time inside the window, or adjust the route",
    es: "Llame a la organización asociada para confirmar una hora dentro del horario o ajuste la ruta",
  },
  noteTime: {
    en: (note: string): string => `Driver sheet note changes the time: "${note}"`,
    es: (note: string): string => `La nota en la hoja del conductor cambia la hora: "${note}"`,
  },
  noteAction: {
    en: "Confirm the new time with partner and update the schedule",
    es: "Confirme la nueva hora con la organización asociada y actualice el horario",
  },
  missingOrder: { en: "order_no missing", es: "falta order_no" },
  commentConstraint: {
    en: (note: string): string => `Comment says no freezer space ("${note}")`,
    es: (note: string): string =>
      `El comentario indica que no hay espacio en el congelador ("${note}")`,
  },
  unclearComment: {
    en: (note: string): string =>
      `Comment mentions the freezer but its meaning is unclear: "${note}"`,
    es: (note: string): string =>
      `El comentario menciona el congelador, pero no queda claro qué quiere decir: "${note}"`,
  },
  askFrozen: {
    en: "Ask partner whether they can take frozen product",
    es: "Pregunte a la organización asociada si puede recibir productos congelados",
  },
  unknownMode: {
    en: (mode: string): string => `delivery_or_pickup is missing or unknown ("${mode}")`,
    es: (mode: string): string => `falta delivery_or_pickup o se desconoce el valor ("${mode}")`,
  },

  // Advisory intent labels
  noFreezer: { en: "No freezer space", es: "Sin espacio en el congelador" },
  deadline: { en: "Delivery deadline", es: "Hora límite de entrega" },
  callBefore: { en: "Call before arrival", es: "Llamar antes de llegar" },
  removeItem: { en: "Remove an item", es: "Quitar un producto" },
  swapItems: { en: "Swap items", es: "Sustituir productos" },
  checkSize: { en: "Check pallet size", es: "Verificar el tamaño de la tarima" },
  extraFood: { en: "Extra food requested", es: "Se solicitaron alimentos adicionales" },

  // Dialogs, keyboard and print
  close: { en: "Close", es: "Cerrar" },
  draftMessage: { en: "Draft message", es: "Redactar mensaje" },
  partnerDraft: { en: "Partner draft", es: "Borrador para la organización asociada" },
  copyDraft: { en: "Copy draft", es: "Copiar borrador" },
  copied: { en: "Copied", es: "Copiado" },
  copySelected: { en: "Copy selected text", es: "Copiar el texto seleccionado" },
  draftMeta: {
    en: (id: string, partner: string, source: string): string =>
      `Order ${id} · Agency ${partner} · ${source}`,
    es: (id: string, partner: string, source: string): string =>
      `Pedido ${id} · Organización asociada ${partner} · ${source}`,
  },
  copyInstructions: {
    en: "Nothing is sent. Copy it into your email or text.",
    es: "No se envía nada. Copie el borrador en su correo electrónico o mensaje de texto.",
  },
  draftFor: {
    en: (agency: string): string => `Draft for ${agency}`,
    es: (agency: string): string => `Borrador para ${agency}`,
  },
  templateSource: { en: "Template", es: "Plantilla" },
  claudeSource: { en: "Claude", es: "Claude" },
  fallbackSource: { en: "Template (Claude unavailable)", es: "Plantilla (Claude no disponible)" },
  shortcuts: { en: "Shortcuts", es: "Atajos" },
  keyboardShortcuts: { en: "Keyboard shortcuts", es: "Atajos de teclado" },
  searchAll: { en: "Search all orders", es: "Buscar en todos los pedidos" },
  moveKeys: { en: "J  K  or  ↑ ↓", es: "J  K  o  ↑ ↓" },
  moveHelp: { en: "Next / previous order", es: "Pedido siguiente / anterior" },
  reviewHelp: {
    en: "Leave search and review the order",
    es: "Salir de la búsqueda y revisar el pedido",
  },
  draftHelp: {
    en: "Draft a partner message",
    es: "Redactar un mensaje para la organización asociada",
  },
  escapeHelp: {
    en: "Clear search or close a dialog",
    es: "Borrar la búsqueda o cerrar un cuadro de diálogo",
  },
  showHelp: { en: "Show this help", es: "Mostrar esta ayuda" },
  singleKeys: { en: "Single-key shortcuts on", es: "Atajos de una sola tecla activados" },
  keysAdvice: {
    en: "Turn these off if you use speech input or they get in the way. Buttons and Tab always work.",
    es: "Desactive estos atajos si usa el dictado por voz o si le estorban. Los botones y la tecla Tab siempre funcionan.",
  },
  exportHolds: { en: "Export holds", es: "Exportar retenciones" },
  exportCompact: { en: "Export", es: "Exportar" },
  exportSuffix: { en: " holds", es: " retenciones" },
  downloadCsv: { en: "Download CSV", es: "Descargar CSV" },
  printHolds: { en: "Print holds", es: "Imprimir retenciones" },
  exportAll: { en: "Export holds · All towns", es: "Exportar retenciones · Todas las localidades" },
  printTitle: { en: "Pickup and delivery holds", es: "Pedidos retenidos para recoger o entregar" },
  printMeta: {
    en: (timestamp: string): string =>
      `pantree · from the portal export · printed ${timestamp} · Checked by ________`,
    es: (timestamp: string): string =>
      `pantree · datos exportados del portal · impresión: ${timestamp} · Revisó ________`,
  },
  printWho: { en: "Agency · order · date", es: "Organización asociada · pedido · fecha" },
  printWhat: { en: "Issue and what to do", es: "Problema y pasos a seguir" },
  groupCount: {
    en: (group: string, count: number): string => `${group} (${count})`,
    es: (group: string, count: number): string => `${group} (${count})`,
  },
  exportCount: {
    en: (group: string, count: number): string => `${group}: ${count}`,
    es: (group: string, count: number): string => `${group}: ${count}`,
  },

  // Errors
  retry: { en: "Retry", es: "Volver a intentar" },
  timeout: {
    en: (seconds: number): string =>
      `The server didn’t answer in ${seconds} seconds. Check your connection, then retry.`,
    es: (seconds: number): string =>
      `El servidor no respondió en ${seconds} segundos. Revise su conexión y vuelva a intentarlo.`,
  },
  offline: {
    en: "Can’t reach the server. Check your connection, then retry.",
    es: "No se pudo conectar con el servidor. Revise su conexión y vuelva a intentarlo.",
  },
  loadError: {
    en: (status: number): string => `Orders didn’t load (error ${status}). Retry shortly.`,
    es: (status: number): string =>
      `No se pudieron cargar los pedidos (error ${status}). Vuelva a intentarlo en unos momentos.`,
  },
  genericError: {
    en: "Something went wrong. Retry shortly.",
    es: "Algo salió mal. Vuelva a intentarlo en unos momentos.",
  },
  reconnecting: {
    en: "Can’t reach the server. Retrying every 5 seconds…",
    es: "No se pudo conectar con el servidor. Se volverá a intentar cada 5 segundos…",
  },
  notFound: { en: "Not found", es: "No se encontró" },
  missingRevision: { en: "Missing order or revision", es: "Falta el pedido o la versión" },
  snapshotChanged: {
    en: "Snapshot changed. Refresh and review again.",
    es: "Los datos cambiaron. Actualice la página y vuelva a revisar.",
  },
  resolveHolds: {
    en: "Resolve all holds in the source and re-export.",
    es: "Resuelva todas las retenciones en el sistema de origen y vuelva a exportar los datos.",
  },
  waitingExport: {
    en: "Waiting for a complete, valid export. Refresh shortly.",
    es: "En espera de una exportación completa y válida. Actualice la página en unos momentos.",
  },
  unavailable: { en: "Review unavailable", es: "Revisión no disponible" },
  noStage: { en: "No export for this stage", es: "No hay datos exportados para esta etapa" },

  // Replay
  simulation: { en: "Simulation", es: "Simulación" },
  replayOrder: { en: "Replay an order", es: "Simular un pedido" },
  sampleOrder: { en: "Sample order", es: "Pedido de ejemplo" },
  originalOrder: { en: "Original order", es: "Pedido original" },
  noChanges: { en: "No quantity changes shown", es: "No se muestran cambios de cantidad" },
  seeChanges: {
    en: "See all changes in the table below.",
    es: "Vea todos los cambios en la tabla de abajo.",
  },
  summaryWindow: {
    en: (window: string): string => `Driver window · ${window}`,
    es: (window: string): string => `Horario del conductor · ${window}`,
  },
  checkNote: { en: " · Check the driver’s note.", es: " · Revise la nota del conductor." },
  reviewUpdate: { en: "Review the pantry update", es: "Revisar el mensaje para la despensa" },
  requestedTime: {
    en: (time: string): string => `${time} requested`,
    es: (time: string): string => `Hora solicitada: ${time}`,
  },
  orderLines: { en: "Primarius order lines", es: "Productos del pedido en Primarius" },
  startOver: { en: "Start over", es: "Volver a empezar" },
  ordered: { en: "Ordered", es: "Pedido" },
  released: { en: "Released", es: "Autorizado" },
  picked: { en: "Picked", es: "Preparado" },
  item: { en: "Item", es: "Producto" },
  note: { en: "Note", es: "Nota" },
  caseLegend: { en: "Cases · — not shown yet", es: "Cajas · — aún no se muestra" },
  driverSheet: { en: "Driver sheet", es: "Hoja del conductor" },
  hideSheet: { en: "Hide sheet", es: "Ocultar hoja" },
  addSheet: { en: "Add driver sheet", es: "Agregar hoja del conductor" },
  noRow: { en: "No matching row", es: "No hay una fila que coincida" },
  sheetWindow: {
    en: (window: string): string => `Window ${window}`,
    es: (window: string): string => `Horario: ${window}`,
  },
  sheetNote: {
    en: (note: string): string => ` · Driver note “${note}”`,
    es: (note: string): string => ` · Nota del conductor: “${note}”`,
  },
  unconfirmed: {
    en: "Delivery time unconfirmed. No sheet in this view.",
    es: "Hora de entrega sin confirmar. No hay hoja en esta vista.",
  },
  cancelled: {
    en: (type: string, time: string, reason: string): string =>
      `${type} at ${time} cancelled (${reason}). Verify whether this affects the order.`,
    es: (type: string, time: string, reason: string): string =>
      `Se canceló la actividad «${type}» de las ${time} (${reason}). Verifique si esto afecta el pedido.`,
  },
  sources: { en: "Source records and limits", es: "Registros de origen y limitaciones" },
  sourceIds: {
    en: (partner: string, id: string): string => `Agency ${partner} · Order ${id}`,
    es: (partner: string, id: string): string => `Organización asociada ${partner} · Pedido ${id}`,
  },
  calendarMatch: {
    en: (type: string, time: string): string =>
      `Airtable · ${type} at ${time} · Same agency and date. Order link unknown.`,
    es: (type: string, time: string): string =>
      `Airtable · ${type} a las ${time} · Misma organización asociada y fecha. Se desconoce si corresponde al pedido.`,
  },
  exportStatus: {
    en: (status: string, placed: string): string =>
      `Export status: ${status}. Placed ${placed}. The release and pick timestamps are unavailable.`,
    es: (status: string, placed: string): string =>
      `Estado en la exportación: ${status}. Pedido realizado el ${placed}. No se dispone de la fecha ni la hora de autorización y preparación.`,
  },
  directory: {
    en: (freezer: string, cooler: string): string =>
      `Agency directory · Freezer: ${freezer}. Cooler: ${cooler}. Current space is unknown.`,
    es: (freezer: string, cooler: string): string =>
      `Directorio de organizaciones asociadas · Congelador: ${freezer}. Refrigerador: ${cooler}. Se desconoce el espacio disponible actualmente.`,
  },
  ordering: {
    en: (by: string, software: string): string => `Ordering · ${by} · Agency records: ${software}`,
    es: (by: string, software: string): string =>
      `Quién hace el pedido · ${by} · Registros de la organización asociada: ${software}`,
  },
  noDistribution: {
    en: "No matching distribution in the Dec 11–31 calendar. This does not rule out a distribution.",
    es: "No se encontró una distribución que coincida en el calendario del 11 al 31 de diciembre. Aun así, podría haber una distribución.",
  },
  referenceOnly: {
    en: "Dec 11 catalog and inventory · Reference only. No pallet is linked to this order.",
    es: "Catálogo e inventario del 11 de diciembre · Solo como referencia. Ninguna tarima está vinculada a este pedido.",
  },
  noListing: { en: "No listing", es: "No figura en el catálogo" },
  pantryView: { en: "What the pantry sees", es: "Lo que ve la despensa" },
  prepareUpdate: { en: "Prepare the update", es: "Preparar el mensaje" },
  editUpdate: { en: "Edit agency update", es: "Editar el mensaje para la organización asociada" },
  backToEditing: { en: "Back to editing", es: "Volver a editar" },
  previewPantry: { en: "Preview as pantry", es: "Ver como lo verá la despensa" },
  draftOnly: { en: "Draft only. Nothing is sent.", es: "Solo es un borrador. No se envía nada." },

  // Known display values only
  delivery: { en: "Delivery", es: "Entrega" },
  pickup: { en: "Pickup", es: "Recogida" },
  entered: { en: "Entered", es: "Ingresado" },
  reviewed: { en: "Reviewed", es: "Revisado" },
  confirmed: { en: "Confirmed", es: "Confirmado" },
  frozen: { en: "Frozen", es: "Congelado" },
  dry: { en: "Dry", es: "Seco" },
  refrigerated: { en: "Refrigerated", es: "Refrigerado" },
  yes: { en: "yes", es: "sí" },
  no: { en: "no", es: "no" },
  shelter: { en: "Shelter or residential program", es: "Albergue o programa residencial" },
  marketHost: { en: "Mobile market host", es: "Sede del mercado móvil" },
  communityPantry: { en: "Community pantry", es: "Despensa comunitaria" },
  schoolPantry: { en: "School pantry", es: "Despensa escolar" },
  seniorHousing: { en: "Senior housing site", es: "Vivienda para adultos mayores" },
  mealSite: { en: "Meal site", es: "Comedor" },
  churchPantry: { en: "Church pantry", es: "Despensa de iglesia" },
  partnerPortal: { en: "Partner, on the portal", es: "La organización asociada, en el portal" },
  programsOrders: { en: "MCFB Programs places it", es: "Lo hace el equipo de Programas de MCFB" },
  schoolPortal: {
    en: "School counselor, on the portal",
    es: "El personal de orientación escolar, en el portal",
  },
  paper: { en: "Paper", es: "Papel" },
  otherSoftware: { en: "Other pantry software", es: "Otro programa para despensas" },
  mealService: { en: "Meal service", es: "Servicio de comidas" },
  pantryDay: { en: "Pantry day", es: "Día de despensa" },
  schoolDay: { en: "School pantry day", es: "Día de despensa escolar" },
  seniorDay: { en: "Senior box day", es: "Día de cajas para adultos mayores" },
  mobileMarket: { en: "Mobile market", es: "Mercado móvil" },
  schoolBreak: { en: "School break", es: "Vacaciones escolares" },
  buildingIssue: { en: "Building issue", es: "Problema en el edificio" },
  shortStaff: { en: "Volunteers short", es: "Faltan voluntarios" },
  holiday: { en: "Holiday", es: "Día festivo" },
  weather: { en: "Weather", es: "Mal tiempo" },

  // Quantity-sensitive copy
  orderCount: {
    en: (n: number): string => (n === 1 ? `${n} order` : `${n} orders`),
    es: (n: number): string => (n === 1 ? `${n} pedido` : `${n} pedidos`),
  },
  cases: {
    en: (n: string): string => (n === "1" ? `${n} case` : `${n} cases`),
    es: (n: string): string => (n === "1" ? `${n} caja` : `${n} cajas`),
  },
  itemsChanged: {
    en: (n: number): string => (n === 1 ? `${n} item changed` : `${n} items changed`),
    es: (n: number): string =>
      n === 1 ? `${n} producto con cambios` : `${n} productos con cambios`,
  },
  holdFrozen: {
    en: (n: number): string => (n === 1 ? `Hold ${n} frozen case` : `Hold ${n} frozen cases`),
    es: (n: number): string =>
      n === 1 ? `Retenga ${n} caja de congelados` : `Retenga ${n} cajas de congelados`,
  },
  pickedVerify: {
    en: (n: number): string =>
      n === 1
        ? `${n} frozen case picked · verify freezer space`
        : `${n} frozen cases picked · verify freezer space`,
    es: (n: number): string =>
      n === 1
        ? `Se preparó ${n} caja de congelados · verifique si hay espacio en el congelador`
        : `Se prepararon ${n} cajas de congelados · verifique si hay espacio en el congelador`,
  },
  pickedNoSpace: {
    en: (n: number): string =>
      n === 1
        ? `${n} frozen case picked despite no freezer space`
        : `${n} frozen cases picked despite no freezer space`,
    es: (n: number): string =>
      n === 1
        ? `Se preparó ${n} caja de congelados aunque no hay espacio en el congelador`
        : `Se prepararon ${n} cajas de congelados aunque no hay espacio en el congelador`,
  },
  pickedNoFrozen: {
    en: (n: number): string =>
      n === 1
        ? `${n} frozen case picked despite a request for no frozen food`
        : `${n} frozen cases picked despite a request for no frozen food`,
    es: (n: number): string =>
      n === 1
        ? `Se preparó ${n} caja de congelados aunque se pidió no recibir congelados`
        : `Se prepararon ${n} cajas de congelados aunque se pidió no recibir congelados`,
  },
  deliveryStep: {
    en: (n: number): string =>
      n === 1
        ? `Check with dispatch. If the truck hasn’t left, set the frozen case aside.`
        : `Check with dispatch. If the truck hasn’t left, set the frozen cases aside.`,
    es: (n: number): string =>
      n === 1
        ? `Consulte con despacho. Si el camión aún no ha salido, aparte la caja de congelados.`
        : `Consulte con despacho. Si el camión aún no ha salido, aparte las cajas de congelados.`,
  },
  pickupStep: {
    en: (n: number): string =>
      n === 1
        ? `Check whether the order was picked up. If it’s still here, set the frozen case aside.`
        : `Check whether the order was picked up. If it’s still here, set the frozen cases aside.`,
    es: (n: number): string =>
      n === 1
        ? `Verifique si ya recogieron el pedido. Si sigue aquí, aparte la caja de congelados.`
        : `Verifique si ya recogieron el pedido. Si sigue aquí, aparte las cajas de congelados.`,
  },
  frozenConflict: {
    en: (why: string, n: number, detail: string): string =>
      `${why}, but ${n} frozen case(s) are on the order (${detail})`,
    es: (why: string, n: number, detail: string): string =>
      n === 1
        ? `${why}, pero el pedido incluye ${n} caja de congelados (${detail})`
        : `${why}, pero el pedido incluye ${n} cajas de congelados (${detail})`,
  },
  removedDifference: {
    en: (description: string, n: string): string =>
      n === "1"
        ? `${description} — removed (${n} case requested).`
        : `${description} — removed (${n} cases requested).`,
    es: (description: string, n: string): string =>
      n === "1"
        ? `${description} — se quitó (se pidió ${n} caja).`
        : `${description} — se quitó (se pidieron ${n} cajas).`,
  },
  addedDifference: {
    en: (description: string, n: string): string =>
      n === "1"
        ? `${description} — added from your note (${n} case).`
        : `${description} — added from your note (${n} cases).`,
    es: (description: string, n: string): string =>
      n === "1"
        ? `${description} — se agregó según su nota (${n} caja).`
        : `${description} — se agregó según su nota (${n} cajas).`,
  },
  changedDifference: {
    en: (description: string, ordered: string, n: string): string =>
      n === "1"
        ? `${description} — changed from ${ordered} to ${n} case.`
        : `${description} — changed from ${ordered} to ${n} cases.`,
    es: (description: string, ordered: string, n: string): string =>
      n === "1"
        ? `${description} — cambió de ${ordered} a ${n} caja.`
        : `${description} — cambió de ${ordered} a ${n} cajas.`,
  },
  listedCases: {
    en: (n: string): string => `${n} cases listed`,
    es: (n: string): string =>
      n === "1" ? `${n} caja en el catálogo` : `${n} cajas en el catálogo`,
  },
  matchingPallets: {
    en: (n: number): string => `${n} matching pallet records`,
    es: (n: number): string =>
      n === 1 ? `${n} registro de tarima que coincide` : `${n} registros de tarimas que coinciden`,
  },
  illustrativeCalls: {
    en: (n: number): string =>
      `The ${n} illustrative calls have no order numbers. They are excluded from the replay.`,
    es: (n: number): string =>
      n === 1
        ? `La llamada de ejemplo (${n}) no tiene número de pedido. Se excluye de la simulación.`
        : `Las ${n} llamadas de ejemplo no tienen números de pedido. Se excluyen de la simulación.`,
  },
  // Review integration additions (map scope, draft language and guards)
  map: { en: "Map", es: "Mapa" },
  filterTown: { en: "Filter by town", es: "Filtrar por localidad" },
  clearTown: { en: "Clear town filter", es: "Quitar filtro de localidad" },
  clearTownFor: {
    en: (town: string): string => `Clear town filter for ${town}`,
    es: (town: string): string => `Quitar filtro de localidad de ${town}`,
  },
  townChip: {
    en: (town: string): string => `${town} ×`,
    es: (town: string): string => `${town} ×`,
  },
  searchScope: {
    en: (q: string): string => `Search · ${q}`,
    es: (q: string): string => `Búsqueda · ${q}`,
  },
  issueCount: {
    en: (count: number): string => ` · ${count} issues`,
    es: (count: number): string => ` · ${count} problemas`,
  },
  partnerLanguage: { en: "Partner language", es: "Idioma de la organización asociada" },
  partnerEnglish: { en: "English", es: "Inglés" },
  partnerSpanish: { en: "Spanish (US)", es: "Español (EE. UU.)" },
  partnerLanguageNote: {
    en: "Separate from the screen language. Ask the partner which they prefer; nothing is assumed.",
    es: "Es independiente del idioma de la pantalla. Pregunte a la organización asociada cuál prefiere; no se da nada por hecho.",
  },
  spanishTemplateSource: {
    en: "Spanish template (not reviewed by a bilingual MCFB staff member)",
    es: "Plantilla en español (sin revisión de personal bilingüe de MCFB)",
  },
  unsavedEdit: {
    en: "You edited this draft. What should happen to your edit?",
    es: "Usted editó este borrador. ¿Qué quiere hacer con su edición?",
  },
  keepEditSwitch: {
    en: "Keep my edit and switch",
    es: "Guardar mi edición y cambiar",
  },
  discardEditSwitch: { en: "Discard my edit and switch", es: "Descartar mi edición y cambiar" },
  cancel: { en: "Cancel", es: "Cancelar" },
  staleEdit: {
    en: "The order changed after you edited this draft. Check the quantities and times.",
    es: "El pedido cambió después de que usted editó este borrador. Revise las cantidades y los horarios.",
  },
  keepEdit: { en: "Keep my edit", es: "Conservar mi edición" },
  useNewText: { en: "Use the new text", es: "Usar el texto nuevo" },
  pendingBlock: {
    en: "Choose what to do with your edit before copying.",
    es: "Elija qué hacer con su edición antes de copiar.",
  },
  staleBlock: {
    en: "Keep your edit or use the new text before copying.",
    es: "Conserve su edición o use el texto nuevo antes de copiar.",
  },
  emptyBlock: {
    en: "The draft is empty.",
    es: "El borrador está vacío.",
  },
  emptyParentheses: { en: "empty parentheses ()", es: "paréntesis vacíos ()" },
  missingDraftFacts: {
    en: (values: string) => "Check these details missing from the draft before sending · " + values,
    es: (values: string) =>
      "Antes de enviar, revise estos datos que faltan en el borrador · " + values,
  },
  junkBlock: {
    en: (words: string): string => `Fix the draft text first: ${words}.`,
    es: (words: string): string => `Primero corrija el texto del borrador: ${words}.`,
  },
  editKept: {
    en: "Your earlier edit is kept for this order.",
    es: "Se conserva su edición anterior para este pedido.",
  },
} as const;
