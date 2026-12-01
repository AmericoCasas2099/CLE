"use strict";
const express = require("express");
const crypto = require("node:crypto");
const { pool } = require("../repositories/baseRepository");

const router = express.Router();
function clavesIguales(recibida, esperada) {
  if (typeof recibida !== "string" || typeof esperada !== "string" || !esperada) return false;
  const a = crypto.createHash("sha256").update(recibida).digest();
  const b = crypto.createHash("sha256").update(esperada).digest();
  return crypto.timingSafeEqual(a, b);
}

// Ruta exclusiva para comunicación entre servicios, no para el gateway público.
router.get("/maestros/:maestroId/grupos-activos", async (req, res, next) => {
  if (!clavesIguales(req.get("X-CLE-Internal-Key"), process.env.CLE_INTERNAL_API_KEY)) {
    return res.status(403).json({ error: "ACCESO_INTERNO_DENEGADO" });
  }
  const { maestroId } = req.params;
  if (!/^[1-9]\d*$/.test(maestroId) || !Number.isSafeInteger(Number(maestroId)) ||
      Number(maestroId) > 2147483647) {
    return res.status(400).json({ error: "MAESTRO_ID_INVALIDO" });
  }
  try {
    const resultado = await pool.query(`
      SELECT COUNT(*)::int AS total
        FROM public.grupo AS g
        JOIN public.periodo AS p ON p.periodo_id = g.periodo_id
       WHERE g.maestro_id = $1
         AND g.estatus = 'Activo'
         AND g.fecha_cierre IS NULL
         AND p.estatus = 'Activo'
         AND p.fecha_cierre IS NULL
    `, [Number(maestroId)]);
    const total = resultado.rows[0].total;
    return res.json({ maestro_id: Number(maestroId),
      tiene_grupos_activos: total > 0, total_grupos_activos: total });
  } catch (error) { return next(error); }
});

module.exports = router;
