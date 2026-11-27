/** Conversión referencial de tasas para mostrar en pantalla (el cálculo oficial lo hace el backend). */
export function teaDesde(tipo, valorPct, capDias) {
  const v = Number(valorPct) / 100;
  if (!(v > 0)) return null;
  if (tipo === 'NOMINAL') {
    const cap = Number(capDias) || 1;
    if (cap < 1 || cap > 360) return null;
    return (1 + v / (360 / cap)) ** (360 / cap) - 1;
  }
  return v;
}
export const temDesde = (tea) => (tea == null ? null : (1 + tea) ** (30 / 360) - 1);
