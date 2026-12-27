// Schermen openen elkaar via deze acties, zodat ze niet in een kring van elkaar afhangen.

const uitvoerders = {};
export const registreer = acties => Object.assign(uitvoerders, acties);

/** Opent de objectpagina, eventueel bij één opname. */
export const openObject = (id, opnameId) => uitvoerders.openObject(id, opnameId);
/** Opent het formulier voor een bestaande opname (record), of een nieuwe (null) van een object. */
export const openFormulier = (opname, obj) => uitvoerders.openFormulier(opname, obj);
/** Toont de hemelkaart met dit object in het midden. */
export const toonOpKaart = id => uitvoerders.toonOpKaart(id);
/** Opent het venster om een belichtingsdoel te kiezen. */
export const kiesDoel = id => uitvoerders.kiesDoel(id);
/** Opent een foto op volledig scherm. */
export const toonFoto = (opname, opties) => uitvoerders.toonFoto(opname, opties);
