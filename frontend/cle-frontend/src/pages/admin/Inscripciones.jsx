import { useState, useEffect } from 'react'
import {
  ClipboardList,
  UserPlus,
  UserMinus,
  Eye,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  UsersRound,
  GraduationCap,
  Info,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { SelectorPeriodo } from '@/components/SelectorPeriodo'

function nombreCompleto(persona) {
  if (!persona) return ''
  return [persona.nombre, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(' ')
    .trim()
}

function formatFecha(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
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
      // Continuar con siguiente clave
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
      // Continuar con siguiente clave
    }
  }

  const rawId =
    user?.usuario_id ??
    user?.id ??
    tokenPayload?.usuario_id ??
    tokenPayload?.user_id ??
    tokenPayload?.id ??
    (tokenPayload?.sub && !String(tokenPayload.sub).includes('@') ? tokenPayload.sub : null)

  const usuarioId = Number(rawId)
  const rolId = Number(
    user?.rol?.rol_id ?? user?.rol_id ?? tokenPayload?.rol_id ?? tokenPayload?.rol
  )
  const rolNombre = String(
    user?.rol?.nombre ?? (typeof user?.rol === 'string' ? user.rol : '') ?? tokenPayload?.rol ?? ''
  )
    .trim()
    .toLowerCase()

  const maestroIdDirecto = Number(user?.maestro_id ?? tokenPayload?.maestro_id)

  return {
    usuarioId: !Number.isNaN(usuarioId) && usuarioId > 0 ? usuarioId : null,
    rolId: !Number.isNaN(rolId) && rolId > 0 ? rolId : null,
    isMaestro: rolId === 2 || rolNombre === 'maestro',
    maestroIdDirecto:
      !Number.isNaN(maestroIdDirecto) && maestroIdDirecto > 0 ? maestroIdDirecto : null,
  }
}

function extractApiError(err, fallback, includeStatus = false) {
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

  return includeStatus && status ? `[HTTP ${status}] ${message}` : message
}

function getBadgeEstatusInscripcion(estatusRaw) {
  const est = estatusRaw || 'Inscrito'
  if (est === 'Baja' || est === 'Cancelado') {
    return 'bg-rose-50 text-rose-700 ring-rose-600/20'
  }
  if (est === 'Aprobado') {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
  }
  if (est === 'Reprobado') {
    return 'bg-amber-50 text-amber-800 ring-amber-600/20'
  }
  return 'bg-indigo-50 text-indigo-700 ring-indigo-600/20'
}

export function Inscripciones() {
  const identity = getAuthIdentity()
  const isMaestro = identity.isMaestro

  const [inscripciones, setInscripciones] = useState([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [limite] = useState(20)

  // Catálogos auxiliares completos (todas las páginas)
  const [todosGrupos, setTodosGrupos] = useState([])
  const [misGrupos, setMisGrupos] = useState([])
  const [avisoDocente, setAvisoDocente] = useState(null)
  const [alumnos, setAlumnos] = useState([])
  const [periodos, setPeriodos] = useState([])

  // Filtros (CLE-264: grupo, periodo, alumno y estatus)
  const [periodoFilter, setPeriodoFilter] = useState('Todos')
  const [grupoFilter, setGrupoFilter] = useState('Todos')
  const [alumnoFilter, setAlumnoFilter] = useState('Todos')
  const [estatusFilter, setEstatusFilter] = useState('Todos')
  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [bannerMessage, setBannerMessage] = useState('')

  // Modales (Detalle CLE-269, Crear CLE-205, Cancelar/Baja CLE-266)
  const [detailInscripcion, setDetailInscripcion] = useState(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState(null)

  const cargarTodo = async (targetPage = pagina) => {
    setLoading(true)
    setLoadError('')
    setAvisoDocente(null)

    try {
      const [resMisGrupos, resTodosGrupos, resAlumnos, resPeriodos] = await Promise.allSettled([
        isMaestro
          ? fetchAllPaginated('/api/v1/grupos/mis-grupos', 'grupos')
          : Promise.resolve(null),
        fetchAllPaginated('/api/v1/grupos', 'grupos'),
        fetchAllPaginated('/api/v1/alumnos', 'alumnos'),
        fetchAllPaginated('/api/v1/periodos', 'periodos'),
      ])

      const listaTodos =
        resTodosGrupos.status === 'fulfilled' ? resTodosGrupos.value : []
      setTodosGrupos(listaTodos)

      if (resAlumnos.status === 'fulfilled') {
        setAlumnos(resAlumnos.value)
      }
      if (resPeriodos.status === 'fulfilled') {
        setPeriodos(resPeriodos.value)
      }

      let gruposPermitidos = listaTodos
      if (isMaestro) {
        if (resMisGrupos.status === 'rejected') {
          const err = resMisGrupos.reason
          const errCode = err?.response?.data?.error
          if (err?.response?.status === 404 || errCode === 'PERFIL_NO_REGISTRADO') {
            setAvisoDocente({
              titulo: extractApiError(err, 'Debes registrar tu perfil de Maestro primero.'),
              detalle:
                'Tu cuenta tiene rol Maestro, pero aún no cuenta con un perfil académico registrado en Gestión Académica → Maestros.',
            })
          } else {
            setAvisoDocente({
              titulo: 'No se pudieron consultar tus grupos asignados',
              detalle: extractApiError(
                err,
                'Verifica con el Administrador que tu perfil docente esté activo.'
              ),
            })
          }
          gruposPermitidos = []
        } else {
          const rawMis = Array.isArray(resMisGrupos.value) ? resMisGrupos.value : []
          const mapUnicos = new Map()
          rawMis.forEach((g) => {
            if (g?.grupo_id != null) mapUnicos.set(Number(g.grupo_id), g)
          })
          gruposPermitidos = Array.from(mapUnicos.values())

          if (gruposPermitidos.length === 0) {
            setAvisoDocente({
              titulo: 'Sin grupos asignados en este momento',
              detalle:
                'Tu perfil docente está activo, pero aún no tienes grupos asignados. Solicita al Administrador asignarte un grupo en Operación → Grupos.',
            })
          }
        }
      }
      setMisGrupos(gruposPermitidos)

      if (isMaestro && gruposPermitidos.length === 0) {
        setInscripciones([])
        setTotal(0)
        setPagina(1)
        return
      }

      const baseFilterParams = {}
      if (alumnoFilter !== 'Todos') baseFilterParams.alumno_id = Number(alumnoFilter)
      if (periodoFilter !== 'Todos') baseFilterParams.periodo_id = Number(periodoFilter)
      if (estatusFilter !== 'Todos') baseFilterParams.estatus = estatusFilter

      if (isMaestro) {
        // El backend exige grupo_id cuando consulta un Maestro
        const hasSelectedInPermitidos =
          grupoFilter !== 'Todos' &&
          gruposPermitidos.some((g) => Number(g.grupo_id) === Number(grupoFilter))

        const effectiveGroupFilter = hasSelectedInPermitidos ? grupoFilter : 'Todos'
        if (grupoFilter !== 'Todos' && !hasSelectedInPermitidos) {
          setGrupoFilter('Todos')
        }

        const targetGroups =
          effectiveGroupFilter !== 'Todos'
            ? gruposPermitidos.filter((g) => Number(g.grupo_id) === Number(effectiveGroupFilter))
            : gruposPermitidos

        const resultsPerGroup = await Promise.all(
          targetGroups.map((g) =>
            fetchAllPaginated('/api/v1/inscripciones', 'inscripciones', {
              ...baseFilterParams,
              grupo_id: Number(g.grupo_id),
            })
          )
        )

        const uniqueInsMap = new Map()
        resultsPerGroup.flat().forEach((ins) => {
          if (ins?.inscripcion_id != null) {
            uniqueInsMap.set(Number(ins.inscripcion_id), ins)
          }
        })

        const filtradasDocente = Array.from(uniqueInsMap.values()).sort(
          (a, b) => Number(b.inscripcion_id) - Number(a.inscripcion_id)
        )
        setInscripciones(filtradasDocente)
        setTotal(filtradasDocente.length)
        setPagina(1)
      } else {
        if (grupoFilter !== 'Todos') baseFilterParams.grupo_id = Number(grupoFilter)
        const resIns = await api.get('/api/v1/inscripciones', {
          params: { ...baseFilterParams, pagina: targetPage, limite },
          skipAuthRedirect: true,
        })
        const data = resIns.data || {}
        const listaIns = extractList(data, 'inscripciones')
        setInscripciones(listaIns)
        setTotal(Number(data.total ?? listaIns.length))
        setPagina(Number(data.pagina ?? targetPage))
      }
    } catch (err) {
      setLoadError(
        extractApiError(err, 'No se pudo obtener el listado de inscripciones desde el servidor.')
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarTodo(1)
  }, [periodoFilter, grupoFilter, alumnoFilter, estatusFilter])

  const gruposVisibles = isMaestro ? misGrupos : todosGrupos
  const gruposMap = Object.fromEntries(
    [...todosGrupos, ...misGrupos].map((g) => [Number(g.grupo_id), g])
  )
  const alumnosMap = Object.fromEntries(alumnos.map((a) => [Number(a.alumno_id), a]))
  const periodosMap = Object.fromEntries(periodos.map((p) => [Number(p.periodo_id), p]))

  const resolverInfo = (ins) => {
    const grupo = ins.grupo || gruposMap[Number(ins.grupo_id)]
    const alumno = ins.alumno || alumnosMap[Number(ins.alumno_id)]
    const periodo =
      grupo?.periodo ||
      (grupo?.periodo_id ? periodosMap[Number(grupo.periodo_id)] : null)

    return {
      grupo,
      alumno,
      periodo,
      grupoClave: grupo?.clave_grupo || `Grupo #${ins.grupo_id}`,
      alumnoNombre: nombreCompleto(alumno) || `Alumno #${ins.alumno_id}`,
      matricula: alumno?.matricula || '—',
      periodoNombre: periodo?.nombre || '—',
      periodoId: periodo?.periodo_id ?? grupo?.periodo_id ?? null,
    }
  }

  const filtradas = inscripciones.filter((ins) => {
    const info = resolverInfo(ins)

    if (
      periodoFilter !== 'Todos' &&
      info.periodoId != null &&
      Number(info.periodoId) !== Number(periodoFilter)
    ) {
      return false
    }

    const q = search.trim().toLowerCase()
    if (!q) return true

    const texto = [
      String(ins.inscripcion_id || ''),
      String(ins.alumno_id || ''),
      String(ins.grupo_id || ''),
      info.grupoClave,
      info.alumnoNombre,
      info.matricula,
      info.periodoNombre,
      ins.estatus || '',
    ]
      .join(' ')
      .toLowerCase()

    return texto.includes(q)
  })

  const totalPages = Math.max(1, Math.ceil(total / limite))
  const activasCount = inscripciones.filter(
    (i) => (i.estatus || 'Inscrito') === 'Inscrito'
  ).length
  const bajasCount = inscripciones.filter(
    (i) => i.estatus === 'Baja' || i.estatus === 'Cancelado'
  ).length

  return (
    <div className="space-y-6 p-8">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            {isMaestro ? 'Inscripciones de Mis Grupos' : 'Gestión de Inscripciones'}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {isMaestro
              ? `Consulta los alumnos inscritos en tus ${misGrupos.length} grupo(s) asignado(s), registra altas o tramita bajas sin eliminar historial.`
              : `Consulta las inscripciones registradas (${total} en total), filtra por grupo, periodo o alumno y gestiona altas o bajas.`}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => cargarTodo(pagina)}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            Consultar
          </button>

          <button
            type="button"
            onClick={() => {
              setBannerMessage('')
              setIsCreateOpen(true)
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <UserPlus className="size-4" />
            Nueva Inscripción
          </button>
        </div>
      </div>

      {avisoDocente && !loading && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">{avisoDocente.titulo}</p>
            <p className="mt-0.5">{avisoDocente.detalle}</p>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
            <ClipboardList className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Total inscripciones</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{total}</p>
            <p className="mt-0.5 text-xs text-zinc-500">Registros históricos y vigentes</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <GraduationCap className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Inscritos vigentes</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{activasCount}</p>
            <p className="mt-0.5 text-xs text-zinc-500">En la vista actual</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
            <UsersRound className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Bajas registradas</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{bajasCount}</p>
            <p className="mt-0.5 text-xs text-zinc-500">Conservadas con historial</p>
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

      {/* TABLA DE INSCRIPCIONES (CLE-264) */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="space-y-3 border-b border-zinc-200 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                placeholder="Buscar por ID, matrícula, alumno o grupo…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Filtros por Periodo, Grupo y Alumno (CLE-264) */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-52">
                <SelectorPeriodo
                  id="ins-filter-periodo"
                  label=""
                  value={periodoFilter}
                  onChange={setPeriodoFilter}
                  periodos={periodos}
                  includeAll
                  allLabel="Todos los periodos"
                />
              </div>

              <select
                aria-label="Filtrar por grupo"
                value={grupoFilter}
                onChange={(e) => setGrupoFilter(e.target.value)}
                className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Todos">
                  {isMaestro
                    ? `Todos mis grupos (${gruposVisibles.length})`
                    : `Todos los grupos (${gruposVisibles.length})`}
                </option>
                {gruposVisibles.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>
                    #{g.grupo_id} · {g.clave_grupo}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por alumno"
                value={alumnoFilter}
                onChange={(e) => setAlumnoFilter(e.target.value)}
                className="h-10 max-w-[220px] rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Todos">Todos los alumnos</option>
                {alumnos.map((a) => (
                  <option key={a.alumno_id} value={a.alumno_id}>
                    #{a.alumno_id} · {a.matricula ? `${a.matricula} · ` : ''}
                    {nombreCompleto(a)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="inline-flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-1">
            {['Todos', 'Inscrito', 'Baja', 'Aprobado', 'Reprobado'].map((est) => (
              <button
                key={est}
                type="button"
                onClick={() => setEstatusFilter(est)}
                className={cn(
                  'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                  estatusFilter === est
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                )}
              >
                {est}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-indigo-600" />
            Consultando inscripciones…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => cargarTodo(pagina)}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Reintentar consulta
            </button>
          </div>
        ) : filtradas.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <ClipboardList className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              No se encontraron inscripciones
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              Ningún registro coincide con los filtros de grupo, periodo, alumno o estatus aplicados.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs text-zinc-500">
                    <th className="px-5 py-2.5 font-medium">ID</th>
                    <th className="px-5 py-2.5 font-medium">Alumno</th>
                    <th className="px-5 py-2.5 font-medium">Grupo / Periodo</th>
                    <th className="px-5 py-2.5 font-medium">Fecha inscripción</th>
                    <th className="px-5 py-2.5 font-medium">Calif. Final</th>
                    <th className="px-5 py-2.5 font-medium">Estatus</th>
                    <th className="px-5 py-2.5 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filtradas.map((ins) => {
                    const info = resolverInfo(ins)
                    const est = ins.estatus || 'Inscrito'
                    const yaEsBaja = est === 'Baja' || est === 'Cancelado'

                    return (
                      <tr key={ins.inscripcion_id} className="transition-colors hover:bg-zinc-50/70">
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium text-zinc-500">
                          #{ins.inscripcion_id}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="font-medium text-zinc-900">{info.alumnoNombre}</p>
                          <p className="font-mono text-xs text-zinc-500">
                            {info.matricula !== '—' ? info.matricula : `alumno_id: ${ins.alumno_id}`}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="font-mono text-xs font-semibold text-zinc-900">
                            {info.grupoClave}{' '}
                            <span className="font-normal text-zinc-400">(#{ins.grupo_id})</span>
                          </p>
                          <p className="text-xs text-zinc-500">Periodo {info.periodoNombre}</p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-600">
                          {formatFecha(ins.fecha_inscripcion)}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-zinc-800">
                          {ins.calificacion_final != null ? ins.calificacion_final : '—'}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                              getBadgeEstatusInscripcion(est)
                            )}
                          >
                            {est}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailInscripcion({ ...ins, info })}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600"
                            >
                              <Eye className="size-3.5" />
                              Detalle
                            </button>

                            <button
                              type="button"
                              disabled={yaEsBaja}
                              onClick={() => {
                                setBannerMessage('')
                                setCancelTarget({ ...ins, info })
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:pointer-events-none disabled:opacity-40"
                            >
                              <UserMinus className="size-3.5" />
                              {yaEsBaja ? 'En Baja' : 'Cancelar / Baja'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            {!isMaestro && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/50 px-5 py-3 text-xs text-zinc-500">
                <p>
                  Mostrando <span className="font-medium text-zinc-900">{filtradas.length}</span> de{' '}
                  <span className="font-medium text-zinc-900">{total}</span> registros · Página{' '}
                  <span className="font-medium text-zinc-900">{pagina}</span> de{' '}
                  <span className="font-medium text-zinc-900">{totalPages}</span>
                </p>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagina <= 1 || loading}
                    onClick={() => cargarTodo(pagina - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40"
                  >
                    <ChevronLeft className="size-3.5" />
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={pagina >= totalPages || loading}
                    onClick={() => cargarTodo(pagina + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40"
                  >
                    Siguiente
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* MODAL DETALLE DE INSCRIPCIÓN (CLE-269) */}
      {detailInscripcion && (
        <DetalleInscripcionModal
          inscripcion={detailInscripcion}
          onClose={() => setDetailInscripcion(null)}
        />
      )}

      {/* MODAL REGISTRAR INSCRIPCIÓN (CLE-205) */}
      {isCreateOpen && (
        <NuevaInscripcionModal
          isMaestro={isMaestro}
          misGrupos={misGrupos}
          todosGrupos={todosGrupos}
          alumnos={alumnos}
          onClose={() => setIsCreateOpen(false)}
          onSuccess={(nuevaIns) => {
            setIsCreateOpen(false)
            setBannerMessage(
              `Inscripción #${nuevaIns.inscripcion_id} registrada correctamente.`
            )
            cargarTodo(1)
          }}
        />
      )}

      {/* MODAL CONFIRMAR CANCELACIÓN / BAJA (CLE-266 · CLE-282) */}
      {cancelTarget && (
        <ConfirmarBajaModal
          inscripcion={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSuccess={(actualizada) => {
            setCancelTarget(null)
            setBannerMessage(
              `La inscripción #${actualizada.inscripcion_id} cambió a estatus "Baja" sin eliminar su historial.`
            )
            cargarTodo(pagina)
          }}
        />
      )}
    </div>
  )
}

function DetalleInscripcionModal({ inscripcion, onClose }) {
  const [detalle, setDetalle] = useState(inscripcion)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const cargar = async () => {
      try {
        const res = await api.get(`/api/v1/inscripciones/${inscripcion.inscripcion_id}`, {
          skipAuthRedirect: true,
        })
        if (!active) return
        if (res.data?.inscripcion) {
          setDetalle((prev) => ({ ...prev, ...res.data.inscripcion }))
        }
      } catch {
        // Conserva fila local
      } finally {
        if (active) setLoading(false)
      }
    }
    cargar()
    return () => {
      active = false
    }
  }, [inscripcion.inscripcion_id])

  const est = detalle.estatus || 'Inscrito'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Detalle de Inscripción #{detalle.inscripcion_id}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">Ficha completa del registro académico</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="px-6 py-5 text-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-indigo-600" />
              Consultando inscripción…
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
              <div className="col-span-2">
                <dt className="text-xs text-zinc-500">Alumno</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">
                  {inscripcion.info?.alumnoNombre} (#{detalle.alumno_id})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Grupo</dt>
                <dd className="mt-0.5 font-mono font-semibold text-zinc-900">
                  {inscripcion.info?.grupoClave}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Periodo</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">
                  {inscripcion.info?.periodoNombre}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Estatus actual</dt>
                <dd className="mt-0.5">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                      getBadgeEstatusInscripcion(est)
                    )}
                  >
                    {est}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Calificación final</dt>
                <dd className="mt-0.5 font-mono font-semibold text-zinc-900">
                  {detalle.calificacion_final != null ? detalle.calificacion_final : 'Sin asentar'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Semestre al inscribirse</dt>
                <dd className="mt-0.5 font-mono font-medium text-zinc-900">
                  {detalle.semestre_al_inscribirse != null
                    ? `${detalle.semestre_al_inscribirse}°`
                    : 'No aplica'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Fecha de inscripción</dt>
                <dd className="mt-0.5 text-xs font-medium text-zinc-700">
                  {formatFecha(detalle.fecha_inscripcion)}
                </dd>
              </div>
            </dl>
          )}
        </div>

        <div className="flex justify-end border-t border-zinc-200 bg-zinc-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

function NuevaInscripcionModal({
  isMaestro,
  misGrupos,
  todosGrupos,
  alumnos,
  onClose,
  onSuccess,
}) {
  const [grupoId, setGrupoId] = useState('')
  const [alumnoId, setAlumnoId] = useState('')
  const [semestre, setSemestre] = useState('')
  const [incluirOtrosGrupos, setIncluirOtrosGrupos] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const misIds = new Set(misGrupos.map((g) => Number(g.grupo_id)))
  const otrosGrupos = todosGrupos.filter((g) => !misIds.has(Number(g.grupo_id)))
  const alumnoSeleccionado =
    alumnos.find((a) => Number(a.alumno_id) === Number(alumnoId)) || null
  const esExterno = alumnoSeleccionado?.tipo_alumno === 'Externo'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const payload = {
        grupo_id: grupoId !== '' ? Number(grupoId) : undefined,
        alumno_id: alumnoId !== '' ? Number(alumnoId) : undefined,
        ...(!esExterno && semestre !== ''
          ? { semestre_al_inscribirse: Number(semestre) }
          : {}),
      }

      const res = await api.post('/api/v1/inscripciones', payload, {
        skipAuthRedirect: true,
      })
      const created = res.data?.inscripcion || res.data || {}
      onSuccess({
        inscripcion_id: created.inscripcion_id ?? Date.now(),
        grupo_id: created.grupo_id ?? payload.grupo_id,
        alumno_id: created.alumno_id ?? payload.alumno_id,
        estatus: created.estatus ?? 'Inscrito',
      })
    } catch (err) {
      setError(extractApiError(err, 'No se pudo registrar la inscripción.', true))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Registrar Nueva Inscripción</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Asocia un alumno activo a un grupo con cupo disponible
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
              <label htmlFor="ins-grupo" className="text-xs font-medium text-zinc-700">
                Grupo <span className="text-rose-600">*</span>
              </label>
              <select
                id="ins-grupo"
                value={grupoId}
                onChange={(e) => {
                  setGrupoId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un grupo…</option>
                {!isMaestro ? (
                  todosGrupos.map((g) => (
                    <option key={g.grupo_id} value={g.grupo_id}>
                      #{g.grupo_id} · {g.clave_grupo} (Cupo: {g.cupo_maximo} · {g.estatus})
                    </option>
                  ))
                ) : (
                  <>
                    <optgroup label={`Mis grupos asignados (${misGrupos.length})`}>
                      {misGrupos.length === 0 ? (
                        <option value="" disabled>
                          No tienes grupos asignados
                        </option>
                      ) : (
                        misGrupos.map((g) => (
                          <option key={g.grupo_id} value={g.grupo_id}>
                            #{g.grupo_id} · {g.clave_grupo} (Cupo: {g.cupo_maximo} · {g.estatus})
                          </option>
                        ))
                      )}
                    </optgroup>
                    {incluirOtrosGrupos && otrosGrupos.length > 0 && (
                      <optgroup label={`Otros grupos (${otrosGrupos.length} · prueba de permisos)`}>
                        {otrosGrupos.map((g) => (
                          <option key={g.grupo_id} value={g.grupo_id}>
                            #{g.grupo_id} · {g.clave_grupo} (Otro maestro · {g.estatus})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                )}
              </select>

              {isMaestro && otrosGrupos.length > 0 && (
                <label className="mt-1 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-500">
                  <input
                    type="checkbox"
                    checked={incluirOtrosGrupos}
                    onChange={(e) => setIncluirOtrosGrupos(e.target.checked)}
                    className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Mostrar grupos de otros maestros (para probar validación de permisos)</span>
                </label>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="ins-alumno" className="text-xs font-medium text-zinc-700">
                Alumno <span className="text-rose-600">*</span>
              </label>
              <select
                id="ins-alumno"
                value={alumnoId}
                onChange={(e) => {
                  const val = e.target.value
                  setAlumnoId(val)
                  const alum = alumnos.find((a) => Number(a.alumno_id) === Number(val))
                  if (alum?.tipo_alumno === 'Externo') {
                    setSemestre('')
                  } else {
                    setSemestre(alum?.semestre != null ? String(alum.semestre) : '')
                  }
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un alumno…</option>
                {alumnos.map((a) => (
                  <option key={a.alumno_id} value={a.alumno_id}>
                    #{a.alumno_id} · {a.matricula ? `[${a.matricula}] ` : ''}
                    {nombreCompleto(a)} ({a.estatus || 'Activo'})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="ins-semestre" className="text-xs font-medium text-zinc-700">
                Semestre al inscribirse{' '}
                <span className="font-normal text-zinc-400">
                  {esExterno
                    ? '(no aplica para externos)'
                    : '(requerido para alumnos internos)'}
                </span>
              </label>
              <input
                id="ins-semestre"
                type="number"
                min={1}
                max={15}
                disabled={esExterno}
                placeholder={esExterno ? 'Sin semestre (Externo)' : 'Ej. 1, 5, 9…'}
                value={semestre}
                onChange={(e) => {
                  setSemestre(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-zinc-100 disabled:text-zinc-400"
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
              Registrar Inscripción
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ConfirmarBajaModal({ inscripcion, onClose, onSuccess }) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleConfirm = async () => {
    setSubmitting(true)
    setError('')

    const id = inscripcion.inscripcion_id
    const intentos = [
      () =>
        api.patch(
          `/api/v1/inscripciones/${id}/estatus`,
          { estatus: 'Baja' },
          { skipAuthRedirect: true }
        ),
      () =>
        api.put(
          `/api/v1/inscripciones/${id}/estatus`,
          { estatus: 'Baja' },
          { skipAuthRedirect: true }
        ),
      () =>
        api.patch(
          `/api/v1/inscripciones/${id}/cancelar`,
          {},
          { skipAuthRedirect: true }
        ),
      () =>
        api.patch(
          `/api/v1/inscripciones/${id}`,
          { estatus: 'Baja' },
          { skipAuthRedirect: true }
        ),
      () =>
        api.delete(`/api/v1/inscripciones/${id}`, {
          skipAuthRedirect: true,
        }),
    ]

    try {
      let res = null
      let lastErr = null

      for (const ejecutar of intentos) {
        try {
          res = await ejecutar()
          lastErr = null
          break
        } catch (err) {
          lastErr = err
          const status = err.response?.status
          // Solo probar ruta alternativa si el endpoint o método HTTP no existe
          if (status !== 404 && status !== 405) {
            throw err
          }
        }
      }

      if (lastErr) throw lastErr

      const updated = res?.data?.inscripcion || res?.data || {}
      onSuccess({
        ...inscripcion,
        ...updated,
        inscripcion_id: id,
        estatus: updated.estatus ?? 'Baja',
      })
    } catch (err) {
      setError(extractApiError(err, 'No se pudo cancelar la inscripción.', true))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start gap-3.5 px-6 pt-6 pb-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertTriangle className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-zinc-900">
              ¿Cancelar inscripción #{inscripcion.inscripcion_id}?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Se actualizará el estatus de{' '}
              <strong className="text-zinc-800">{inscripcion.info?.alumnoNombre}</strong> en el
              grupo <strong className="text-zinc-800">{inscripcion.info?.grupoClave}</strong> a{' '}
              <span className="font-semibold text-rose-700">"Baja"</span> sin eliminar el registro
              ni sus calificaciones previas.
            </p>

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {submitting && <Loader2 className="size-3.5 animate-spin" />}
            Confirmar Cancelación
          </button>
        </div>
      </div>
    </div>
  )
}

export default Inscripciones