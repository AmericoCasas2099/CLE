const { fallo } = require("../utils/http");

// Se calcula la nota sobre 100 con ponderaciones relativas. Tanto 25/25/50
// como 0.25/0.25/0.50 dan el mismo resultado.
function calcularFinal(unidades, calificaciones) {
  if (!Array.isArray(unidades) || !unidades.length) {
    throw fallo(409, "UNIDADES_NO_CONFIGURADAS", "El nivel no tiene unidades configuradas");
  }
  const ids = new Set();
  let sumaPesos = 0;
  for (const unidad of unidades) {
    const id = Number(unidad.unidad_id);
    const peso = Number(unidad.ponderacion);
    if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id) || !Number.isFinite(peso) || peso <= 0) {
      throw fallo(502, "UNIDADES_INVALIDAS", "Las unidades académicas tienen identificadores o ponderaciones inválidas");
    }
    ids.add(id);
    sumaPesos += peso;
  }
  if (!Number.isFinite(sumaPesos) || sumaPesos <= 0) {
    throw fallo(502, "PONDERACION_INVALIDA", "La ponderación total del nivel es inválida");
  }

  const notas = new Map();
  for (const registro of calificaciones) {
    const id = Number(registro.unidad_id);
    const nota = Number(registro.calificacion);
    if (!ids.has(id) || notas.has(id) || !Number.isFinite(nota) || nota < 0 || nota > 100) {
      throw fallo(409, "CALIFICACIONES_INCONSISTENTES", "Hay calificaciones duplicadas, inválidas o de otro nivel");
    }
    notas.set(id, nota);
  }
  const completas = unidades.every(u => notas.has(Number(u.unidad_id)));
  if (!completas) return null;
  const total = unidades.reduce((acc, u) =>
    acc + notas.get(Number(u.unidad_id)) * Number(u.ponderacion), 0) / sumaPesos;
  return Math.round((total + Number.EPSILON) * 100) / 100;
}

module.exports = { calcularFinal };
