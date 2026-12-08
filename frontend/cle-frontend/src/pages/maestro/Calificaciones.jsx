import { useState, useEffect } from 'react'
import {
  Award,
  Plus,
  Pencil,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  Clock,
  Info,
  X,
  Columns3,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { SelectorPeriodo } from '@/components/SelectorPeriodo'

const TODAS_UNIDADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function nombreCompleto(persona) {
  if (!persona) return ''
  return [persona.nombre, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(' ')
    .trim()
}

function extractList(payload, key) {
  if (Array.isArray(payload?.[key])) return payload[key]
  if (Array.isArray(payload?.data?.[key])) return payload.data[key]
  if (Array.isArray(payload?.items)) return payload.items
  if (Array.isArray(payload)) return payload
  return []
}

async function fetchAllPaginated(endpoint, dataKey, baseParams = {}, maxPages = 15) {
  let page = 1
  let allItems = []
  let total = null

  while (page <= maxPages) {
    const res = await api.get(endpoint, {
      params: { ...baseParams, pagina: page },
      skipAuthRedirect: true,
    })
    const payload = res.data || {}
    const items = extractList(payload, dataKey)

    if (total === null && payload.total != null) {
      total = Number(payload.total)
    }

    allItems = allItems.concat(items)

    if (items.length === 0) break
    if (total !== null && allItems.length >= total) break

    const serverLimit = Number(payload.limite || payload.limit || 0)
    if (serverLimit > 0 && items.length < serverLimit) break
    if (total === null && serverLimit === 0) break

    page += 1
  }

  return allItems
}

function getAuthIdentity() {
  let user = null
  for (const key of ['cle_user', 'user', 'usuario']) {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        user = JSON.parse(raw)
        break
      }
    } catch {
      // Siguiente clave
    }
  }

  let tokenPayload = null
  for (const key of ['cle_token', 'token', 'access_token']) {
    try {
      const token = localStorage.getItem(key)
      if (token && token.split('.').length === 3) {
        const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
        tokenPayload = JSON.parse(atob(base64))
        break
      }
    } catch {
      // Siguiente clave
    }
  }

  const rolId = Number(
    user?.rol?.rol_id ?? user?.rol_id ?? tokenPayload?.rol_id ?? tokenPayload?.rol
  )
  const rolNombre = String(
    user?.rol?.nombre ?? (typeof user?.rol === 'string' ? user.rol : '') ?? tokenPayload?.rol ?? ''
  )
    .trim()
    .toLowerCase()

  return {
    rolId: !Number.isNaN(rolId) && rolId > 0 ? rolId : null,
    isAdmin: rolId === 1 || rolNombre === 'administrador' || rolNombre === 'admin',
    isMaestro: rolId === 2 || rolNombre === 'maestro',
    isAlumno: rolId === 3 || rolNombre === 'alumno',
  }
}

function extractApiError(err, fallback) {
  const status = err.response?.status
  const data = err.response?.data
  const apiError = data?.error

  let message = fallback
  if (Array.isArray(apiError?.detalles) && apiError.detalles.length > 0) {
    message = apiError.detalles.map((d) => d.mensaje).join(' · ')
  } else if (Array.isArray(data?.detalles) && data.detalles.length > 0) {
    message = data.detalles.map((d) => d.mensaje).join(' · ')
  } else {
    const rawMsg =
      (typeof apiError === 'string' ? apiError : apiError?.mensaje) ||
      data?.mensaje ||
      data?.message ||
      data?.detail
    if (typeof rawMsg === 'string' && rawMsg.trim()) {
      message = rawMsg
    }
  }

  return status ? `[HTTP ${status}] ${message}` : message
}

function getBadgeEstatus(estatusRaw) {
  const est = estatusRaw || 'Inscrito'
  if (est === 'Aprobado') return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
  if (est === 'Reprobado') return 'bg-amber-50 text-amber-800 ring-amber-600/20'
  if (est === 'Baja' || est === 'Cancelado') return 'bg-rose-50 text-rose-700 ring-rose-600/20'
  if (est === 'En curso') return 'bg-sky-50 text-sky-700 ring-sky-600/20'
  return 'bg-indigo-50 text-indigo-700 ring-indigo-600/20'
}

export function Calificaciones() {
  const identity = getAuthIdentity()
  const { isAdmin, isMaestro, isAlumno } = identity

  const [grupos, setGrupos] = useState([])
  const [todosGrupos, setTodosGrupos] = useState([])
  const [evaluaciones, setEvaluaciones] = useState([])
  const [alumnosInfoMap, setAlumnosInfoMap] = useState({})
  const [periodos, setPeriodos] = useState([])

  const [periodoFilter, setPeriodoFilter] = useState('Todos')
  const [grupoFilter, setGrupoFilter] = useState('Todos')
  const [search, setSearch] = useState('')
  const [verTodasUnidades, setVerTodasUnidades] = useState(false)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [avisoRol, setAvisoRol] = useState('')
  const [bannerMessage, setBannerMessage] = useState('')
  const [actionLoadingKey, setActionLoadingKey] = useState(null)

  const [capturePreset, setCapturePreset] = useState(null)
  const [editTarget, setEditTarget] = useState(null)

  const cargarDatos = async () => {
    setLoading(true)
    setLoadError('')
    setAvisoRol('')

    try {
      const [resTodosGrupos, resPeriodos, resAlumnosAdmin] = await Promise.allSettled([
        fetchAllPaginated('/api/v1/grupos', 'grupos'),
        fetchAllPaginated('/api/v1/periodos', 'periodos'),
        isAdmin ? fetchAllPaginated('/api/v1/alumnos', 'alumnos') : Promise.resolve([]),
      ])

      const listaTodosGrupos =
        resTodosGrupos.status === 'fulfilled' ? resTodosGrupos.value : []
      setTodosGrupos(listaTodosGrupos)

      if (resPeriodos.status === 'fulfilled') {
        setPeriodos(resPeriodos.value)
      }

      const mapaAlumnos = {}
      if (resAlumnosAdmin.status === 'fulfilled') {
        resAlumnosAdmin.value.forEach((a) => {
          if (a?.alumno_id != null) mapaAlumnos[Number(a.alumno_id)] = a
        })
      }

      if (isMaestro || isAdmin) {
        let gruposVisibles = listaTodosGrupos

        if (isMaestro) {
          try {
            gruposVisibles = await fetchAllPaginated('/api/v1/grupos/mis-grupos', 'grupos')
          } catch (err) {
            setAvisoRol(
              extractApiError(err, 'Debes registrar tu perfil de Maestro primero.')
            )
            gruposVisibles = []
          }
        }

        setGrupos(gruposVisibles)

        if (gruposVisibles.length === 0) {
          setEvaluaciones([])
          setAlumnosInfoMap(mapaAlumnos)
          return
        }

        const targetGroups =
          grupoFilter !== 'Todos'
            ? gruposVisibles.filter((g) => Number(g.grupo_id) === Number(grupoFilter))
            : gruposVisibles

        // Consultar notas U1-U10 y padrón enriquecido de cada grupo en paralelo
        const resultadosGrupos = await Promise.all(
          targetGroups.map(async (g) => {
            const gId = Number(g.grupo_id)
            const [resNotas, resAlumnosGrupo] = await Promise.allSettled([
              api.get(`/api/v1/grupos/${gId}/calificaciones`, { skipAuthRedirect: true }),
              fetchAllPaginated(`/api/v1/grupos/${gId}/alumnos`, 'alumnos'),
            ])

            if (resAlumnosGrupo.status === 'fulfilled') {
              resAlumnosGrupo.value.forEach((al) => {
                if (al?.alumno_id != null) {
                  mapaAlumnos[Number(al.alumno_id)] = {
                    ...mapaAlumnos[Number(al.alumno_id)],
                    ...al,
                  }
                }
              })
            }

            if (resNotas.status !== 'fulfilled') return []

            const data = resNotas.value.data || {}
            const listaAlumnos = Array.isArray(data.alumnos) ? data.alumnos : []

            return listaAlumnos.map((item) => ({
              inscripcion_id: Number(item.inscripcion_id),
              alumno_id: Number(item.alumno_id),
              grupo_id: Number(data.grupo_id ?? gId),
              clave_grupo: data.clave_grupo || g.clave_grupo || `Grupo #${gId}`,
              periodo_id: data.periodo_id ?? g.periodo_id ?? null,
              estatus: item.estatus || 'Inscrito',
              calificaciones: item.calificaciones || {},
              unidades_calificadas: Number(item.unidades_calificadas ?? 0),
              promedio_actual: item.promedio_actual ?? null,
              calificacion_final: item.calificacion_final ?? null,
            }))
          })
        )

        const unicosMap = new Map()
        resultadosGrupos.flat().forEach((row) => {
          if (row?.inscripcion_id != null) {
            unicosMap.set(Number(row.inscripcion_id), row)
          }
        })

        setAlumnosInfoMap(mapaAlumnos)
        setEvaluaciones(
          Array.from(unicosMap.values()).sort(
            (a, b) => Number(b.inscripcion_id) - Number(a.inscripcion_id)
          )
        )
      } else if (isAlumno) {
        setGrupos(listaTodosGrupos)
        let perfilAlumno = null
        try {
          const resPerfil = await api.get('/api/v1/alumnos/mi-perfil', {
            skipAuthRedirect: true,
          })
          perfilAlumno = resPerfil.data?.alumno || null
          if (perfilAlumno?.alumno_id != null) {
            mapaAlumnos[Number(perfilAlumno.alumno_id)] = perfilAlumno
          }
        } catch {
          // Continuar si el perfil aún no existe
        }
        setAlumnosInfoMap(mapaAlumnos)

        let listaIns = []
        try {
          listaIns = await fetchAllPaginated(
            '/api/v1/inscripciones/mis-inscripciones',
            'inscripciones'
          )
        } catch {
          try {
            const allIns = await fetchAllPaginated('/api/v1/inscripciones', 'inscripciones')
            listaIns = perfilAlumno?.alumno_id
              ? allIns.filter((i) => Number(i.alumno_id) === Number(perfilAlumno.alumno_id))
              : allIns
          } catch {
            setAvisoRol(
              'El servicio de calificaciones aún no expone una ruta pública para rol Alumno.'
            )
            setEvaluaciones([])
            return
          }
        }

        const detallesAlumno = await Promise.all(
          listaIns.map(async (ins) => {
            const insId = Number(ins.inscripcion_id)
            let casillas = {}
            let unidadesCal = 0
            let promActual = null
            let calFinal = ins.calificacion_final ?? null

            try {
              const resDet = await api.get(`/api/v1/inscripciones/${insId}/calificaciones`, {
                skipAuthRedirect: true,
              })
              const d = resDet.data || {}
              casillas = d.calificaciones || {}
              unidadesCal = Number(d.unidades_calificadas ?? 0)
              promActual = d.promedio_actual ?? null
              if (d.calificacion_final_guardada != null) {
                calFinal = d.calificacion_final_guardada
              }
            } catch {
              // Conservar datos base de la inscripción
            }

            return {
              inscripcion_id: insId,
              alumno_id: Number(ins.alumno_id),
              grupo_id: Number(ins.grupo_id),
              clave_grupo: ins.grupo?.clave_grupo || `Grupo #${ins.grupo_id}`,
              periodo_id: ins.grupo?.periodo_id ?? null,
              estatus: ins.estatus || 'Inscrito',
              calificaciones: casillas,
              unidades_calificadas: unidadesCal,
              promedio_actual: promActual,
              calificacion_final: calFinal,
            }
          })
        )

        setEvaluaciones(detallesAlumno)
      }
    } catch (err) {
      setLoadError(
        extractApiError(err, 'No se pudieron consultar las calificaciones desde el servidor.')
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarDatos()
  }, [grupoFilter])

  const gruposMap = Object.fromEntries(
    [...todosGrupos, ...grupos].map((g) => [Number(g.grupo_id), g])
  )
  const periodosMap = Object.fromEntries(periodos.map((p) => [Number(p.periodo_id), p]))

  // Mostrar U1-U4 por defecto (más cualquier unidad U5-U10 que ya tenga nota) o U1-U10 completo
  const unidadesVisibles = verTodasUnidades
    ? TODAS_UNIDADES
    : TODAS_UNIDADES.filter(
        (u) =>
          u <= 4 ||
          evaluaciones.some(
            (ev) => ev.calificaciones?.[`U${u}`] !== null && ev.calificaciones?.[`U${u}`] !== undefined
          )
      )

  const filasFiltradas = evaluaciones
    .map((ev) => {
      const grupoObj = gruposMap[Number(ev.grupo_id)]
      const alumnoObj = alumnosInfoMap[Number(ev.alumno_id)]
      const periodoId = ev.periodo_id ?? grupoObj?.periodo_id ?? null
      const periodoObj = periodoId ? periodosMap[Number(periodoId)] : null

      return {
        ...ev,
        clave_grupo: ev.clave_grupo || grupoObj?.clave_grupo || `Grupo #${ev.grupo_id}`,
        alumnoNombre: nombreCompleto(alumnoObj) || `Alumno #${ev.alumno_id}`,
        matricula: alumnoObj?.matricula || '—',
        periodoId,
        periodoNombre: periodoObj?.nombre || (periodoId ? `Periodo #${periodoId}` : '—'),
      }
    })
    .filter((row) => {
      if (
        periodoFilter !== 'Todos' &&
        row.periodoId != null &&
        Number(row.periodoId) !== Number(periodoFilter)
      ) {
        return false
      }
      if (grupoFilter !== 'Todos' && Number(row.grupo_id) !== Number(grupoFilter)) {
        return false
      }
      const q = search.trim().toLowerCase()
      if (!q) return true

      return [
        String(row.inscripcion_id),
        row.clave_grupo,
        row.alumnoNombre,
        row.matricula,
        row.periodoNombre,
        row.estatus || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })

  // PATCH /api/v1/inscripciones/{id}/finalizar o /reabrir
  const handleAccionInscripcion = async (row, accion) => {
    const insId = Number(row.inscripcion_id)
    setActionLoadingKey(`ins-${insId}`)
    setBannerMessage('')

    try {
      await api.patch(
        `/api/v1/inscripciones/${insId}/${accion}`,
        {},
        { skipAuthRedirect: true }
      )
      setBannerMessage(
        accion === 'finalizar'
          ? `Evaluación de inscripción #${insId} finalizada y calificación final guardada.`
          : `Evaluación de inscripción #${insId} reabierta (estatus "En curso", notas U1–U10 conservadas).`
      )
      await cargarDatos()
    } catch (err) {
      setLoadError(
        extractApiError(
          err,
          `No se pudo ${accion === 'finalizar' ? 'finalizar' : 'reabrir'} la evaluación.`
        )
      )
    } finally {
      setActionLoadingKey(null)
    }
  }

  // PATCH /api/v1/grupos/{id}/finalizar o /reabrir
  const handleAccionGrupo = async (accion) => {
    if (grupoFilter === 'Todos') return
    const gId = Number(grupoFilter)
    setActionLoadingKey(`grp-${gId}`)
    setBannerMessage('')

    try {
      const res = await api.patch(
        `/api/v1/grupos/${gId}/${accion}`,
        {},
        { skipAuthRedirect: true }
      )
      const procesadas = res.data?.procesadas
      setBannerMessage(
        accion === 'finalizar'
          ? `Grupo #${gId} finalizado${
              procesadas != null ? ` (${procesadas} evaluaciones procesadas)` : ''
            }.`
          : `Evaluaciones del grupo #${gId} reabiertas.`
      )
      await cargarDatos()
    } catch (err) {
      setLoadError(
        extractApiError(
          err,
          `No se pudo ${accion === 'finalizar' ? 'finalizar' : 'reabrir'} el grupo.`
        )
      )
    } finally {
      setActionLoadingKey(null)
    }
  }

  const totalFinalizadas = filasFiltradas.filter(
    (r) => r.calificacion_final != null || r.estatus === 'Aprobado' || r.estatus === 'Reprobado'
  ).length

  return (
    <div className="space-y-6 p-8">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            {isAlumno
              ? 'Mis Calificaciones'
              : isMaestro
              ? 'Evaluaciones y Calificaciones por Unidad'
              : 'Consulta General de Calificaciones'}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {isAlumno
              ? 'Consulta tus calificaciones registradas por unidad, evaluaciones pendientes y tu calificación final.'
              : isMaestro
              ? 'Registra o modifica calificaciones por unidad (U1–U10) de tus grupos asignados y consulta promedios y calificaciones finales.'
              : 'Consulta global del desempeño académico por unidad (U1–U10) y calificación final de todos los grupos.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setVerTodasUnidades((prev) => !prev)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50"
          >
            <Columns3 className="size-4 text-zinc-500" />
            {verTodasUnidades ? 'Mostrar U1–U4' : 'Mostrar U1–U10'}
          </button>

          <button
            type="button"
            onClick={cargarDatos}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            Actualizar
          </button>

          {isMaestro && (
            <button
              type="button"
              onClick={() => {
                setBannerMessage('')
                setCapturePreset({ grupoId: grupoFilter !== 'Todos' ? grupoFilter : '' })
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <Plus className="size-4" />
              Registrar Calificación
            </button>
          )}
        </div>
      </div>

      {avisoRol && !loading && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p className="font-medium">{avisoRol}</p>
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
            <Award className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">
              {isAlumno ? 'Materias inscritas' : 'Alumnos en consulta'}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {filasFiltradas.length}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Registros en el filtro actual</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <CheckCircle2 className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Evaluaciones finalizadas</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {totalFinalizadas}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Con calificación final guardada</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
            <Clock className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">En curso / pendientes</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {Math.max(0, filasFiltradas.length - totalFinalizadas)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Con promedio provisional activo</p>
          </div>
        </div>
      </div>

      {/* Banner de confirmación */}
      {bannerMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage('')}
            className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* TABLA DE CALIFICACIONES */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              placeholder={
                isAlumno ? 'Buscar grupo o periodo…' : 'Buscar alumno, matrícula o grupo…'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <SelectorPeriodo
                id="calif-filter-periodo"
                label=""
                value={periodoFilter}
                onChange={setPeriodoFilter}
                periodos={periodos}
                includeAll
                allLabel="Todos los periodos"
              />
            </div>

            {!isAlumno && (
              <select
                aria-label="Filtrar por grupo"
                value={grupoFilter}
                onChange={(e) => setGrupoFilter(e.target.value)}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Todos">
                  {isMaestro ? `Todos mis grupos (${grupos.length})` : 'Todos los grupos'}
                </option>
                {grupos.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>
                    #{g.grupo_id} · {g.clave_grupo}
                  </option>
                ))}
              </select>
            )}

            {/* Acciones grupales cuando un Maestro filtra por un grupo específico */}
            {isMaestro && grupoFilter !== 'Todos' && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={actionLoadingKey === `grp-${grupoFilter}`}
                  onClick={() => handleAccionGrupo('finalizar')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Lock className="size-3.5" />
                  Finalizar Grupo
                </button>
                <button
                  type="button"
                  disabled={actionLoadingKey === `grp-${grupoFilter}`}
                  onClick={() => handleAccionGrupo('reabrir')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                >
                  <Unlock className="size-3.5 text-amber-600" />
                  Reabrir Grupo
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-indigo-600" />
            Consultando calificaciones…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={cargarDatos}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Reintentar
            </button>
          </div>
        ) : filasFiltradas.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <Award className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              No hay registros de evaluación disponibles
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              No se encontraron inscripciones o calificaciones que coincidan con los filtros seleccionados.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs text-zinc-500">
                  <th className="px-5 py-2.5 font-medium">Grupo / Periodo</th>
                  {!isAlumno && <th className="px-5 py-2.5 font-medium">Alumno</th>}
                  {unidadesVisibles.map((u) => (
                    <th key={u} className="px-3 py-2.5 text-center font-medium">
                      U{u}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center font-medium">Prom. Actual</th>
                  <th className="px-4 py-2.5 text-center font-medium">Calif. Final</th>
                  <th className="px-4 py-2.5 font-medium">Estatus</th>
                  {isMaestro && <th className="px-5 py-2.5 text-right font-medium">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filasFiltradas.map((row) => {
                  const est = row.estatus || 'Inscrito'
                  const estaBaja = est === 'Baja' || est === 'Cancelado'
                  const estaFinalizada = est === 'Aprobado' || est === 'Reprobado'
                  const puedeEditar = isMaestro && !estaBaja && !estaFinalizada

                  return (
                    <tr key={row.inscripcion_id} className="transition-colors hover:bg-zinc-50/70">
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <p className="font-mono text-xs font-semibold text-zinc-900">
                          {row.clave_grupo}{' '}
                          <span className="font-normal text-zinc-400">
                            (Ins. #{row.inscripcion_id})
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500">{row.periodoNombre}</p>
                      </td>

                      {!isAlumno && (
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="font-medium text-zinc-900">{row.alumnoNombre}</p>
                          <p className="font-mono text-xs text-zinc-500">{row.matricula}</p>
                        </td>
                      )}

                      {/* Casillas U1..U10: distingue nota registrada (incluyendo 0) vs Pendiente */}
                      {unidadesVisibles.map((u) => {
                        const notaValor = row.calificaciones?.[`U${u}`]
                        const tieneNota = notaValor !== null && notaValor !== undefined

                        return (
                          <td key={u} className="whitespace-nowrap px-3 py-3.5 text-center">
                            {tieneNota ? (
                              <div className="inline-flex items-center gap-1">
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-bold ring-1 ring-inset',
                                    Number(notaValor) >= 70
                                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                                      : 'bg-amber-50 text-amber-800 ring-amber-600/20'
                                  )}
                                >
                                  {notaValor}
                                </span>
                                {puedeEditar && (
                                  <button
                                    type="button"
                                    title={`Modificar calificación Unidad ${u}`}
                                    onClick={() => {
                                      setBannerMessage('')
                                      setEditTarget({
                                        inscripcion_id: row.inscripcion_id,
                                        numero_unidad: u,
                                        calificacion: notaValor,
                                        alumnoNombre: row.alumnoNombre,
                                        clave_grupo: row.clave_grupo,
                                      })
                                    }}
                                    className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-indigo-600"
                                  >
                                    <Pencil className="size-3" />
                                  </button>
                                )}
                              </div>
                            ) : puedeEditar ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setBannerMessage('')
                                  setCapturePreset({
                                    grupoId: String(row.grupo_id),
                                    inscripcionId: String(row.inscripcion_id),
                                    unidad: String(u),
                                  })
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-500 transition-colors hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
                              >
                                <Plus className="size-3" />
                                Pendiente
                              </button>
                            ) : (
                              <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                                Pendiente
                              </span>
                            )}
                          </td>
                        )
                      })}

                      {/* Promedio provisional (vw_promedio_alumnos) */}
                      <td className="whitespace-nowrap px-3 py-3.5 text-center font-mono text-xs font-semibold text-zinc-700">
                        {row.promedio_actual != null ? Number(row.promedio_actual).toFixed(2) : '—'}
                      </td>

                      {/* Calificación Final guardada */}
                      <td className="whitespace-nowrap px-4 py-3.5 text-center">
                        {row.calificacion_final != null ? (
                          <span className="inline-flex items-center rounded-lg bg-zinc-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                            {row.calificacion_final}
                          </span>
                        ) : (
                          <span className="text-xs italic text-zinc-400">Sin calcular</span>
                        )}
                      </td>

                      {/* Estatus */}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                            getBadgeEstatus(est)
                          )}
                        >
                          {est}
                        </span>
                      </td>

                      {/* Acciones docentes */}
                      {isMaestro && (
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          {estaBaja ? (
                            <span className="text-xs text-zinc-400">Inscripción en baja</span>
                          ) : estaFinalizada ? (
                            <button
                              type="button"
                              disabled={actionLoadingKey === `ins-${row.inscripcion_id}`}
                              onClick={() => handleAccionInscripcion(row, 'reabrir')}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                            >
                              <Unlock className="size-3.5 text-amber-600" />
                              Reabrir
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={actionLoadingKey === `ins-${row.inscripcion_id}`}
                              onClick={() => handleAccionInscripcion(row, 'finalizar')}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                            >
                              <Lock className="size-3.5" />
                              Finalizar
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODAL CAPTURAR CALIFICACIÓN POR UNIDAD (PUT /api/v1/inscripciones/{id}/calificaciones) */}
      {capturePreset && (
        <RegistrarCalificacionModal
          preset={capturePreset}
          misGrupos={grupos}
          todosGrupos={todosGrupos}
          evaluaciones={evaluaciones}
          alumnosInfoMap={alumnosInfoMap}
          onClose={() => setCapturePreset(null)}
          onSuccess={(msg) => {
            setCapturePreset(null)
            setBannerMessage(msg)
            cargarDatos()
          }}
        />
      )}

      {/* MODAL MODIFICAR CALIFICACIÓN EXISTENTE (PUT /api/v1/inscripciones/{id}/calificaciones) */}
      {editTarget && (
        <EditarCalificacionModal
          calificacionObj={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={(msg) => {
            setEditTarget(null)
            setBannerMessage(msg)
            cargarDatos()
          }}
        />
      )}
    </div>
  )
}

function RegistrarCalificacionModal({
  preset,
  misGrupos,
  todosGrupos,
  evaluaciones,
  alumnosInfoMap,
  onClose,
  onSuccess,
}) {
  const [grupoId, setGrupoId] = useState(preset.grupoId || '')
  const [inscripcionId, setInscripcionId] = useState(preset.inscripcionId || '')
  const [numeroUnidad, setNumeroUnidad] = useState(preset.unidad || '1')
  const [nota, setNota] = useState('')
  const [incluirGruposAjenos, setIncluirGruposAjenos] = useState(false)
  const [alumnosGrupoAjeno, setAlumnosGrupoAjeno] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const misIds = new Set(misGrupos.map((g) => Number(g.grupo_id)))
  const otrosGrupos = todosGrupos.filter((g) => !misIds.has(Number(g.grupo_id)))
  const esGrupoAjeno = grupoId !== '' && !misIds.has(Number(grupoId))

  useEffect(() => {
    if (!esGrupoAjeno || !grupoId) {
      setAlumnosGrupoAjeno([])
      return
    }
    api
      .get(`/api/v1/grupos/${Number(grupoId)}/alumnos`, {
        params: { pagina: 1, limite: 50 },
        skipAuthRedirect: true,
      })
      .then((res) => setAlumnosGrupoAjeno(extractList(res.data, 'alumnos')))
      .catch(() => setAlumnosGrupoAjeno([]))
  }, [grupoId, esGrupoAjeno])

  const listaInscripcionesGrupo = esGrupoAjeno
    ? alumnosGrupoAjeno
    : evaluaciones.filter(
        (ev) =>
          Number(ev.grupo_id) === Number(grupoId) &&
          (ev.estatus || 'Inscrito') !== 'Baja'
      )

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!inscripcionId) {
      setError('Selecciona el grupo y el alumno inscrito antes de guardar.')
      return
    }

    setSubmitting(true)
    const insIdNum = Number(inscripcionId)
    const payload = {
      numero_unidad: numeroUnidad !== '' ? Number(numeroUnidad) : undefined,
      calificacion: nota !== '' ? Number(nota) : undefined,
    }

    try {
      const res = await api.put(
        `/api/v1/inscripciones/${insIdNum}/calificaciones`,
        payload,
        { skipAuthRedirect: true }
      )
      const prom = res.data?.promedio_actual
      onSuccess(
        `Calificación de Unidad ${payload.numero_unidad} guardada correctamente${
          prom != null ? ` · Promedio actual: ${Number(prom).toFixed(2)}` : ''
        }.`
      )
    } catch (err) {
      setError(extractApiError(err, 'No se pudo registrar la calificación.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Registrar Calificación por Unidad
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Selecciona el grupo, alumno inscrito, unidad (U1–U10) y calificación
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-4 px-6 py-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="calif-grupo" className="text-xs font-medium text-zinc-700">
                Grupo <span className="text-rose-600">*</span>
              </label>
              <select
                id="calif-grupo"
                value={grupoId}
                onChange={(e) => {
                  setGrupoId(e.target.value)
                  setInscripcionId('')
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un grupo…</option>
                <optgroup label={`Mis grupos asignados (${misGrupos.length})`}>
                  {misGrupos.map((g) => (
                    <option key={g.grupo_id} value={g.grupo_id}>
                      #{g.grupo_id} · {g.clave_grupo}
                    </option>
                  ))}
                </optgroup>
                {incluirGruposAjenos && otrosGrupos.length > 0 && (
                  <optgroup label="Otros grupos (prueba de permisos)">
                    {otrosGrupos.map((g) => (
                      <option key={g.grupo_id} value={g.grupo_id}>
                        #{g.grupo_id} · {g.clave_grupo} (Otro maestro)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              {otrosGrupos.length > 0 && (
                <label className="mt-1 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-500">
                  <input
                    type="checkbox"
                    checked={incluirGruposAjenos}
                    onChange={(e) => setIncluirGruposAjenos(e.target.checked)}
                    className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Mostrar grupos de otros maestros (para probar validación de permisos)</span>
                </label>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="calif-inscripcion" className="text-xs font-medium text-zinc-700">
                Alumno inscrito <span className="text-rose-600">*</span>
              </label>
              <select
                id="calif-inscripcion"
                value={inscripcionId}
                onChange={(e) => {
                  setInscripcionId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">
                  {grupoId ? 'Selecciona un alumno…' : 'Primero selecciona un grupo…'}
                </option>
                {listaInscripcionesGrupo.map((item) => {
                  const alum = alumnosInfoMap[Number(item.alumno_id)] || item
                  return (
                    <option key={item.inscripcion_id} value={item.inscripcion_id}>
                      Ins. #{item.inscripcion_id} · {nombreCompleto(alum) || `Alumno #${item.alumno_id}`}
                    </option>
                  )
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="calif-unidad" className="text-xs font-medium text-zinc-700">
                  Unidad (U1–U10) <span className="text-rose-600">*</span>
                </label>
                <select
                  id="calif-unidad"
                  value={numeroUnidad}
                  onChange={(e) => {
                    setNumeroUnidad(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {TODAS_UNIDADES.map((u) => (
                    <option key={u} value={u}>
                      Unidad {u}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="calif-valor" className="text-xs font-medium text-zinc-700">
                  Calificación (0–100) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="calif-valor"
                  type="number"
                  step="0.01"
                  placeholder="Ej. 92.5"
                  value={nota}
                  onChange={(e) => {
                    setNota(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              Guardar Calificación
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EditarCalificacionModal({ calificacionObj, onClose, onSuccess }) {
  const [nota, setNota] = useState(
    calificacionObj.calificacion !== null && calificacionObj.calificacion !== undefined
      ? String(calificacionObj.calificacion)
      : ''
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    const insId = Number(calificacionObj.inscripcion_id)
    const payload = {
      numero_unidad: Number(calificacionObj.numero_unidad),
      calificacion: nota !== '' ? Number(nota) : undefined,
    }

    try {
      const res = await api.put(
        `/api/v1/inscripciones/${insId}/calificaciones`,
        payload,
        { skipAuthRedirect: true }
      )
      const prom = res.data?.promedio_actual
      onSuccess(
        `Calificación de Unidad ${payload.numero_unidad} actualizada a ${payload.calificacion}${
          prom != null ? ` · Nuevo promedio: ${Number(prom).toFixed(2)}` : ''
        }.`
      )
    } catch (err) {
      setError(extractApiError(err, 'No se pudo actualizar la calificación.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Modificar Calificación · Unidad {calificacionObj.numero_unidad}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {calificacionObj.alumnoNombre} · Grupo {calificacionObj.clave_grupo}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-4 px-6 py-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-calif-valor" className="text-xs font-medium text-zinc-700">
                Nueva calificación (0–100) <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-calif-valor"
                type="number"
                step="0.01"
                value={nota}
                onChange={(e) => {
                  setNota(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="size-3.5 animate-spin" />}
              Actualizar Calificación
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default Calificaciones