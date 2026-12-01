'use strict';

// Todas las operaciones de programación toman el mismo advisory lock.
// Así no pueden superar los chequeos de empalme dos POST/PATCH simultáneos.
const { pool, porId, crear, modificar } = require('../repositories/baseRepository');
const { fallo } = require('../utils/http');
const { validarMaestro, validarCampus, validarSalon, consultarIdiomaDeNivel } = require('../integraciones');
const { validarPeriodo, validarHorarioBasico } = require('./reglasService');

const LOCK_NAMESPACE = 67420;

async function ejecutar(fn) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock($1, $2)', [LOCK_NAMESPACE, 1]);
    const resultado = await fn(db);
    await db.query('COMMIT');
    return resultado;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

function estadoDe(recurso, tipo) {
  // No asumir que no tener estatus equivale a estar Activo.
  const candidatos = tipo === 'maestro'
    ? [recurso.estatus_usuario, recurso.usuario?.estatus, recurso.usuario?.estatus_usuario,
       recurso.estatus, recurso.estatus_maestro, recurso.estado]
    : [recurso.estatus, recurso.estado, recurso.estatus_salon, recurso.estatus_campus];
  for (const valor of candidatos) {
    if (typeof valor === 'string' && valor.trim()) return valor.trim();
    if (valor && typeof valor === 'object') {
      const nombre = valor.nombre || valor.estatus || valor.estado;
      if (typeof nombre === 'string' && nombre.trim()) return nombre.trim();
    }
  }
  throw fallo(502, 'ESTATUS_EXTERNO_NO_DISPONIBLE',
    `El servicio externo no devolvió el estatus de ${tipo}`);
}

function verificarActivo(recurso, tipo, codigo) {
  if (estadoDe(recurso, tipo).toLowerCase() !== 'activo') {
    throw fallo(409, codigo, `No se puede utilizar un ${tipo} inactivo`);
  }
}

async function verificarMaestro(maestroId, token) {
  const maestro = await validarMaestro(maestroId, token);
  verificarActivo(maestro, 'maestro', 'MAESTRO_INACTIVO');
  return maestro;
}

async function verificarCampus(campusId, token) {
  const campus = await validarCampus(campusId, token);
  verificarActivo(campus, 'campus', 'CAMPUS_INACTIVO');
  return campus;
}

async function verificarSalon(salonId, campusId, token) {
  const salon = await validarSalon(salonId, token);
  verificarActivo(salon, 'salon', 'SALON_INACTIVO');
  if (Number(salon.campus_id) !== Number(campusId)) {
    throw fallo(400, 'SALON_CAMPUS_DISTINTO', 'El salón debe pertenecer al campus del grupo');
  }
  return salon;
}

async function bloquearPeriodos(db, ids) {
  const distintos = [...new Set(ids.map(Number))].sort((a, b) => a - b);
  const resultado = new Map();
  for (const id of distintos) {
    const p = await db.query('SELECT * FROM public.periodo WHERE periodo_id=$1 FOR UPDATE', [id]);
    if (!p.rows[0]) throw fallo(404, 'PERIODO_NO_ENCONTRADO', 'El periodo no existe');
    resultado.set(id, p.rows[0]);
  }
  return resultado;
}

function comprobarPeriodo(periodo) {
  if (periodo.estatus !== 'Activo' || periodo.fecha_cierre != null) {
    throw fallo(409, 'PERIODO_CERRADO', 'El periodo debe estar activo y abierto');
  }
}
function comprobarGrupo(grupo) {
  if (grupo.estatus !== 'Activo' || grupo.fecha_cierre != null) {
    throw fallo(409, 'GRUPO_CERRADO', 'El grupo debe estar activo y abierto');
  }
}

async function bloquearGrupos(db, ids) {
  const distintos = [...new Set(ids.map(Number))].sort((a, b) => a - b);
  const resultado = new Map();
  for (const id of distintos) {
    const g = await db.query('SELECT * FROM public.grupo WHERE grupo_id=$1 FOR UPDATE', [id]);
    if (!g.rows[0]) throw fallo(404, 'GRUPO_NO_ENCONTRADO', 'El grupo no existe');
    resultado.set(id, g.rows[0]);
  }
  return resultado;
}

async function verificarConflictos(db, horario, grupo, excluirId = null) {
  const r = await db.query(`
    SELECT h.horario_id, h.grupo_id, h.salon_id, g.maestro_id
      FROM public.horario h
      JOIN public.grupo g ON g.grupo_id=h.grupo_id
     WHERE g.periodo_id=$1
       AND h.dia_semana=$2
       AND h.hora_inicio < $4::time
       AND h.hora_fin > $3::time
       AND ($5::int IS NULL OR h.horario_id<>$5)
       AND (h.grupo_id=$6 OR h.salon_id=$7 OR g.maestro_id=$8)
     ORDER BY h.horario_id
     LIMIT 1`, [grupo.periodo_id, horario.dia_semana, horario.hora_inicio,
      horario.hora_fin, excluirId, grupo.grupo_id, horario.salon_id, grupo.maestro_id]);
  const conflicto = r.rows[0];
  if (!conflicto) return;
  if (Number(conflicto.grupo_id) === Number(grupo.grupo_id)) {
    throw fallo(409, 'GRUPO_HORARIO_EMPALMADO', 'El grupo ya tiene clase en ese día y horario');
  }
  if (Number(conflicto.salon_id) === Number(horario.salon_id)) {
    throw fallo(409, 'SALON_OCUPADO', 'El salón ya tiene clase en ese día y horario dentro del periodo');
  }
  throw fallo(409, 'MAESTRO_OCUPADO', 'El Maestro ya imparte otra clase en ese día y horario');
}

async function crearHorario(datos, token) {
  return ejecutar(async db => {
    // Leer el periodo y después bloquearlo antes que al grupo.
    const referencia = await porId('grupo', datos.grupo_id, db);
    if (!referencia) throw fallo(404, 'GRUPO_NO_ENCONTRADO', 'El grupo no existe');
    const periodos = await bloquearPeriodos(db, [referencia.periodo_id]);
    const grupos = await bloquearGrupos(db, [datos.grupo_id]);
    const grupo = grupos.get(Number(datos.grupo_id));
    if (Number(referencia.periodo_id) !== Number(grupo.periodo_id)) {
      throw fallo(409, 'GRUPO_MODIFICADO', 'El grupo cambió de periodo');
    }
    comprobarPeriodo(periodos.get(Number(grupo.periodo_id)));
    comprobarGrupo(grupo);
    validarHorarioBasico(datos);
    await verificarSalon(datos.salon_id, grupo.campus_id, token);
    await verificarMaestro(grupo.maestro_id, token);
    await verificarConflictos(db, datos, grupo);
    return crear('horario', datos, db);
  });
}

async function modificarHorario(horarioId, cambios, token) {
  return ejecutar(async db => {
    const anterior = await porId('horario', horarioId, db);
    if (!anterior) throw fallo(404, 'NO_ENCONTRADO', 'No existe el horario');
    const datos = { ...anterior, ...cambios };
    const refs = await Promise.all([porId('grupo', anterior.grupo_id, db),
      porId('grupo', datos.grupo_id, db)]);
    if (refs.some(x => !x)) throw fallo(404, 'GRUPO_NO_ENCONTRADO', 'El grupo no existe');
    const periodos = await bloquearPeriodos(db, refs.map(x => x.periodo_id));
    const grupos = await bloquearGrupos(db, [anterior.grupo_id, datos.grupo_id]);
    const previo = grupos.get(Number(anterior.grupo_id));
    const grupo = grupos.get(Number(datos.grupo_id));
    if (Number(previo.periodo_id) !== Number(refs[0].periodo_id) ||
        Number(grupo.periodo_id) !== Number(refs[1].periodo_id)) {
      throw fallo(409, 'GRUPO_MODIFICADO', 'El grupo cambió de periodo');
    }
    comprobarPeriodo(periodos.get(Number(previo.periodo_id)));
    comprobarPeriodo(periodos.get(Number(grupo.periodo_id)));
    comprobarGrupo(previo);
    comprobarGrupo(grupo);
    validarHorarioBasico(datos);
    await verificarSalon(datos.salon_id, grupo.campus_id, token);
    await verificarMaestro(grupo.maestro_id, token);
    await verificarConflictos(db, datos, grupo, horarioId);
    return modificar('horario', horarioId, cambios, db);
  });
}

async function verificarHorariosExistentes(db, grupoAnterior, grupoNuevo, token) {
  const horarios = await db.query('SELECT * FROM public.horario WHERE grupo_id=$1 ORDER BY horario_id',
    [grupoAnterior.grupo_id]);
  for (const horario of horarios.rows) {
    await verificarSalon(horario.salon_id, grupoNuevo.campus_id, token);
    await verificarConflictos(db, horario, grupoNuevo, horario.horario_id);
  }
}

async function verificarCupoYNivel(db, anterior, nuevo) {
  const r = await db.query(`SELECT COUNT(*)::int AS total,
    COUNT(*) FILTER (WHERE estatus IN ('Inscrito','En curso'))::int AS ocupados
    FROM public.inscripcion WHERE grupo_id=$1`, [anterior.grupo_id]);
  const { total, ocupados } = r.rows[0];
  if (total > 0 && Number(nuevo.periodo_id) !== Number(anterior.periodo_id)) {
    throw fallo(409, 'GRUPO_CON_INSCRIPCIONES', 'No puedes cambiar el periodo de un grupo con inscripciones');
  }
  if (total > 0 && Number(nuevo.nivel_id) !== Number(anterior.nivel_id)) {
    throw fallo(409, 'GRUPO_CON_INSCRIPCIONES', 'No puedes cambiar el nivel de un grupo con inscripciones');
  }
  if (nuevo.cupo_maximo < ocupados) {
    throw fallo(409, 'CUPO_INSUFICIENTE', 'El cupo máximo no puede ser menor a la ocupación actual');
  }
}

async function crearGrupo(datos, token) {
  return ejecutar(async db => {
    const periodos = await bloquearPeriodos(db, [datos.periodo_id]);
    comprobarPeriodo(periodos.get(Number(datos.periodo_id)));
    await verificarMaestro(datos.maestro_id, token);
    await verificarCampus(datos.campus_id, token);
    await consultarIdiomaDeNivel(datos.nivel_id, token);
    return crear('grupo', datos, db);
  });
}

async function modificarGrupo(grupoId, cambios, token) {
  return ejecutar(async db => {
    const anterior = await porId('grupo', grupoId, db);
    if (!anterior) throw fallo(404, 'NO_ENCONTRADO', 'No existe el grupo');
    const nuevo = { ...anterior, ...cambios };
    const periodos = await bloquearPeriodos(db, [anterior.periodo_id, nuevo.periodo_id]);
    comprobarPeriodo(periodos.get(Number(anterior.periodo_id)));
    comprobarPeriodo(periodos.get(Number(nuevo.periodo_id)));
    const grupos = await bloquearGrupos(db, [grupoId]);
    const actual = grupos.get(Number(grupoId));
    if (Number(actual.periodo_id) !== Number(anterior.periodo_id)) {
      throw fallo(409, 'GRUPO_MODIFICADO', 'El grupo cambió de periodo');
    }
    comprobarGrupo(actual);
    const completo = { ...actual, ...cambios };
    await verificarCupoYNivel(db, actual, completo);
    await verificarMaestro(completo.maestro_id, token);
    await verificarCampus(completo.campus_id, token);
    if (Number(completo.nivel_id) !== Number(actual.nivel_id)) {
      await consultarIdiomaDeNivel(completo.nivel_id, token);
    }
    await verificarHorariosExistentes(db, actual, completo, token);
    return modificar('grupo', grupoId, cambios, db);
  });
}

module.exports = { crearGrupo, modificarGrupo, crearHorario, modificarHorario };
