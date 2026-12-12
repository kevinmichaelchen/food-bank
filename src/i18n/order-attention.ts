// Subset of order hold task labels shared with /home.js so the homepage
// doesn't bundle the full 37 KB order-review translation table.
export const orderAttention = {
  verifyPallets: {
    en: "Verify frozen pallets with dispatch",
    es: "Confirme las tarimas de congelados con el equipo de despacho",
  },
  confirmDelivery: { en: "Confirm delivery time", es: "Confirme la hora de entrega" },
  confirmChange: { en: "Confirm the time change", es: "Confirme el cambio de hora" },
  confirmSpace: { en: "Confirm freezer space", es: "Confirme si hay espacio en el congelador" },
  checkData: { en: "Check order data", es: "Revise los datos del pedido" },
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
} as const;
