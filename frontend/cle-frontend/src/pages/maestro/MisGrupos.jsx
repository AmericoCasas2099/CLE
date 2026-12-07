import { useState, useEffect } from 'react'
import {
  UsersRound,
  BookOpen,
  CalendarClock,
  Clock,
  DoorOpen,
  Users,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  GraduationCap,
  ShieldAlert,
  Info,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { SelectorPeriodo } from '@/components/SelectorPeriodo'

export const TEACHER_GROUPS = []

function formatHora(horaStr) {
  if (!horaStr) return '—'
  return String(horaStr).slice(0, 5)
}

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

function extractApiError(err, fallback) {
  const data = err.response?.data
  const apiError = data?.error
  if (Array.isArray(apiError?.detalles) && apiError.detalles.length > 0) {
    return apiError.detalles.map((d) => d.mensaje).join(' · ')
  }
  if (Array.isArray(data?.detalles) && data.detalles.length > 0) {
    return data.detalles.map((d) => d.mensaje).join(' · ')
  }
  const msg = apiError?.mensaje || data?.mensaje || data?.detail
  return typeof msg === 'string' ? msg : fallback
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

export function MisGrupos() {
  const [perfilMaestro, setPerfilMaestro] = useState(null)
  const [perfilNoRegistradoMsg, setPerfilNoRegistradoMsg] = useState('')

  const [gruposAsignados, setGruposAsignados] = useState([])
  const [horarios, setHorarios] = useState([])
  const [salones, setSalones] = useState([])
  const [niveles, setNiveles] = useState([])
  const [idiomas, setIdiomas] = useState([])
  const [campuses, setCampuses] = useState([])
  const [periodos, setPeriodos] = useState([])
  const [alumnos, setAlumnos] = useState([])

  // Filtros de "Mis grupos" (CLE-72)
  const [periodoFilter, setPeriodoFilter] = useState('Todos')
  const [estatusFilter, setEstatusFilter] = useState('Todos')
  const [searchGrupo, setSearchGrupo] = useState('')

  // Grupo seleccionado para consultar lista de alumnos (CLE-73)
  const [selectedGroupId, setSelectedGroupId] = useState(null)
  const [inscripcionesGrupo, setInscripcionesGrupo] = useState([])
  const [loadingAlumnos, setLoadingAlumnos] = useState(false)
  const [alumnosError, setAlumnosError] = useState('')
  const [searchAlumno, setSearchAlumno] = useState('')

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const cargarDatosMaestro = async () => {
    setLoading(true)
    setLoadError('')
    setPerfilNoRegistradoMsg('')

    try {
      const [
        resMisGrupos,
        resHorarios,
        resSalones,
        resNiveles,
        resIdiomas,
        resCampus,
        resPeriodos,
        resAlumnos,
      ] = await Promise.allSettled([
        api.get('/api/v1/grupos/mis-grupos', {
          params: { pagina: 1, limite: 100 },
          skipAuthRedirect: true,
        }),
        api.get('/api/v1/horarios', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
        api.get('/api/v1/salones', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
        api.get('/api/v1/niveles', { skipAuthRedirect: true }),
        api.get('/api/v1/idiomas', { skipAuthRedirect: true }),
        api.get('/api/v1/campus', { params: { pagina: 1, limite: 50 }, skipAuthRedirect: true }),
        api.get('/api/v1/periodos', { params: { pagina: 1, limite: 50 }, skipAuthRedirect: true }),
        api.get('/api/v1/alumnos', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
      ])

      if (resMisGrupos.status === 'rejected') {
        const err = resMisGrupos.reason
        const status = err?.response?.status
        const errCode = err?.response?.data?.error

        // Caso 404 PERFIL_NO_REGISTRADO: "Debes registrar tu perfil de Maestro primero"
        if (status === 404 || errCode === 'PERFIL_NO_REGISTRADO') {
          setPerfilNoRegistradoMsg(
            extractApiError(err, 'Debes registrar tu perfil de Maestro primero.')
          )
          setGruposAsignados([])
          setSelectedGroupId(null)
          setInscripcionesGrupo([])
          return
        }

        if (status === 401 || status === 403) {
          setLoadError('No cuentas con una sesión válida o permisos para consultar tus grupos.')
        } else {
          setLoadError(
            extractApiError(err, 'No se pudieron cargar tus grupos asignados.')
          )
        }
        return
      }

      const soloMisGrupos = extractList(resMisGrupos.value.data, 'grupos')
      setGruposAsignados(soloMisGrupos)

      // Obtener datos del docente desde el objeto maestro embebido en la respuesta
      const maestroEmbebido = soloMisGrupos.find((g) => g.maestro)?.maestro || null
      setPerfilMaestro(maestroEmbebido)

      if (resHorarios.status === 'fulfilled') {
        setHorarios(extractList(resHorarios.value.data, 'horarios'))
      }
      if (resSalones.status === 'fulfilled') {
        setSalones(extractList(resSalones.value.data, 'salones'))
      }
      if (resNiveles.status === 'fulfilled') {
        setNiveles(extractList(resNiveles.value.data, 'niveles'))
      }
      if (resIdiomas.status === 'fulfilled') {
        setIdiomas(extractList(resIdiomas.value.data, 'idiomas'))
      }
      if (resCampus.status === 'fulfilled') {
        setCampuses(extractList(resCampus.value.data, 'campus'))
      }
      if (resPeriodos.status === 'fulfilled') {
        setPeriodos(extractList(resPeriodos.value.data, 'periodos'))
      }
      if (resAlumnos.status === 'fulfilled') {
        setAlumnos(extractList(resAlumnos.value.data, 'alumnos'))
      }

      if (soloMisGrupos.length > 0) {
        const sigueExistiendo = soloMisGrupos.some(
          (g) => Number(g.grupo_id) === Number(selectedGroupId)
        )
        const targetId = sigueExistiendo
          ? Number(selectedGroupId)
          : Number(soloMisGrupos[0].grupo_id)
        setSelectedGroupId(targetId)
      } else {
        setSelectedGroupId(null)
        setInscripcionesGrupo([])
      }
    } finally {
      setLoading(false)
    }
  }

  // CLE-73: Consultar alumnos inscritos del grupo seleccionado
  const consultarAlumnosDeGrupo = async (grupoId) => {
    if (!grupoId) {
      setInscripcionesGrupo([])
      return
    }

    setLoadingAlumnos(true)
    setAlumnosError('')
    try {
      const res = await api.get('/api/v1/inscripciones', {
        params: { grupo_id: Number(grupoId), pagina: 1, limite: 100 },
        skipAuthRedirect: true,
      })
      const lista = extractList(res.data, 'inscripciones')
      setInscripcionesGrupo(
        lista.filter((ins) => Number(ins.grupo_id) === Number(grupoId))
      )
    } catch (err) {
      const status = err.response?.status
      if (status === 401) {
        setAlumnosError('Tu sesión expiró. Inicia sesión nuevamente para consultar tus alumnos.')
      } else if (status === 403) {
        setAlumnosError(
          'Acceso denegado: no tienes permisos para consultar alumnos de un grupo ajeno.'
        )
      } else {
        setAlumnosError(
          extractApiError(err, 'No se pudo cargar la lista de alumnos inscritos en este grupo.')
        )
      }
      setInscripcionesGrupo([])
    } finally {
      setLoadingAlumnos(false)
    }
  }

  useEffect(() => {
    cargarDatosMaestro()
  }, [])

  useEffect(() => {
    if (selectedGroupId) {
      consultarAlumnosDeGrupo(selectedGroupId)
    }
  }, [selectedGroupId])

  const nivelesMap = Object.fromEntries(niveles.map((n) => [Number(n.nivel_id), n]))
  const idiomasMap = Object.fromEntries(idiomas.map((i) => [Number(i.idioma_id), i]))
  const campusesMap = Object.fromEntries(campuses.map((c) => [Number(c.campus_id), c]))
  const periodosMap = Object.fromEntries(periodos.map((p) => [Number(p.periodo_id), p]))
  const salonesMap = Object.fromEntries(salones.map((s) => [Number(s.salon_id), s]))
  const alumnosMap = Object.fromEntries(alumnos.map((a) => [Number(a.alumno_id), a]))

  const resolverInfoGrupo = (g) => {
    const nivelObj = g.nivel || nivelesMap[Number(g.nivel_id)]
    const idiomaObj =
      nivelObj?.idioma || (nivelObj?.idioma_id ? idiomasMap[Number(nivelObj.idioma_id)] : null)
    const campusObj = g.campus || campusesMap[Number(g.campus_id)]
    const periodoObj = g.periodo || periodosMap[Number(g.periodo_id)]
    const horariosGrupo = horarios.filter((h) => Number(h.grupo_id) === Number(g.grupo_id))

    return {
      nivelNombre: nivelObj?.nombre || (g.nivel_id ? `Nivel #${g.nivel_id}` : '—'),
      idiomaNombre: idiomaObj?.nombre || '',
      campusNombre: campusObj?.nombre || (g.campus_id ? `#${g.campus_id}` : '—'),
      periodoNombre: periodoObj?.nombre || (g.periodo_id ? `Periodo #${g.periodo_id}` : '—'),
      horariosGrupo,
    }
  }

  const gruposFiltrados = gruposAsignados.filter((g) => {
    const matchesPeriodo =
      periodoFilter === 'Todos' || Number(g.periodo_id) === Number(periodoFilter)
    const matchesEstatus =
      estatusFilter === 'Todos' || g.estatus === estatusFilter

    const q = searchGrupo.trim().toLowerCase()
    if (!q) return matchesPeriodo && matchesEstatus

    const info = resolverInfoGrupo(g)
    const texto = [
      String(g.grupo_id || ''),
      g.clave_grupo || '',
      info.nivelNombre,
      info.idiomaNombre,
      info.campusNombre,
      info.periodoNombre,
    ]
      .join(' ')
      .toLowerCase()

    return matchesPeriodo && matchesEstatus && texto.includes(q)
  })

  const grupoSeleccionado =
    gruposAsignados.find((g) => Number(g.grupo_id) === Number(selectedGroupId)) || null

  const alumnosFiltrados = inscripcionesGrupo.filter((ins) => {
    const q = searchAlumno.trim().toLowerCase()
    if (!q) return true
    const alum = ins.alumno || alumnosMap[Number(ins.alumno_id)]
    const texto = [
      String(ins.inscripcion_id || ''),
      String(ins.alumno_id || ''),
      alum?.matricula || '',
      nombreCompleto(alum),
      alum?.carrera || '',
      ins.estatus || '',
    ]
      .join(' ')
      .toLowerCase()

    return texto.includes(q)
  })

  const inscripcionesActivasCount = inscripcionesGrupo.filter(
    (i) => (i.estatus || 'Inscrito') !== 'Baja'
  ).length

  const totalBloquesDocente = horarios.filter((h) =>
    gruposAsignados.some((g) => Number(g.grupo_id) === Number(h.grupo_id))
  ).length

  return (
    <div className="space-y-6 p-8">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Mis Grupos
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {perfilMaestro
              ? `Docente: ${nombreCompleto(perfilMaestro)} (Maestro #${perfilMaestro.maestro_id}) · Consulta tus grupos asignados, horarios, salones y alumnos inscritos.`
              : 'Consulta tus grupos asignados, horarios, salones y alumnos inscritos.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            cargarDatosMaestro()
            if (selectedGroupId) consultarAlumnosDeGrupo(selectedGroupId)
          }}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
          Actualizar
        </button>
      </div>

      {/* Aviso del servidor cuando el usuario aún no tiene perfil de Maestro (404 PERFIL_NO_REGISTRADO) */}
      {perfilNoRegistradoMsg && !loading && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <Info className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">{perfilNoRegistradoMsg}</p>
            <p className="mt-0.5">
              Solicita al Administrador completar tu perfil en el directorio de Maestros para comenzar a visualizar tus grupos asignados.
            </p>
          </div>
        </div>
      )}

      {/* KPIs del Maestro */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
            <UsersRound className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Mis grupos asignados</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {gruposAsignados.length}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {gruposAsignados.filter((g) => g.estatus === 'Activo').length} activos
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <GraduationCap className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Alumnos en grupo actual</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {inscripcionesActivasCount}
              {grupoSeleccionado ? (
                <span className="ml-1 text-sm font-normal text-zinc-400">
                  / {grupoSeleccionado.cupo_maximo}
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {grupoSeleccionado
                ? `Grupo ${grupoSeleccionado.clave_grupo}`
                : 'Sin grupo seleccionado'}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200">
            <CalendarClock className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Sesiones semanales</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {totalBloquesDocente}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Bloques de clase programados</p>
          </div>
        </div>
      </div>

      {/* SECCIÓN 1: MIS GRUPOS ASIGNADOS (CLE-72) */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              placeholder="Buscar clave, nivel o campus…"
              value={searchGrupo}
              onChange={(e) => setSearchGrupo(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-56">
              <SelectorPeriodo
                id="maestro-filter-periodo"
                label=""
                value={periodoFilter}
                onChange={setPeriodoFilter}
                periodos={periodos}
                includeAll
                allLabel="Todos los periodos"
              />
            </div>

            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1">
              {[
                { value: 'Todos', label: 'Todos' },
                { value: 'Activo', label: 'Activos' },
                { value: 'Inactivo', label: 'Inactivos' },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setEstatusFilter(tab.value)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                    estatusFilter === tab.value
                      ? 'bg-white text-zinc-900 shadow-2xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-indigo-600" />
            Consultando tus grupos asignados…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <ShieldAlert className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={cargarDatosMaestro}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Reintentar
            </button>
          </div>
        ) : gruposFiltrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <BookOpen className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              No tienes grupos asignados
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              Aún no cuentas con grupos asignados a tu perfil docente o no coinciden con los filtros seleccionados.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {gruposFiltrados.map((g) => {
              const info = resolverInfoGrupo(g)
              const isSelected = Number(selectedGroupId) === Number(g.grupo_id)
              const isActivo = g.estatus === 'Activo'

              return (
                <div
                  key={g.grupo_id}
                  onClick={() => setSelectedGroupId(Number(g.grupo_id))}
                  className={cn(
                    'cursor-pointer rounded-xl border p-4 transition-all',
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600'
                      : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/50'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-900">
                          {g.clave_grupo}
                        </span>
                        <span className="font-mono text-xs text-zinc-400">#{g.grupo_id}</span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-indigo-700">
                        {info.idiomaNombre ? `${info.idiomaNombre} · ` : ''}
                        {info.nivelNombre}
                      </p>
                    </div>

                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
                        isActivo
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                          : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'
                      )}
                    >
                      {g.estatus}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3 text-xs text-zinc-600">
                    <p>
                      <span className="text-zinc-400">Periodo:</span>{' '}
                      <span className="font-medium text-zinc-800">{info.periodoNombre}</span>
                    </p>
                    <p>
                      <span className="text-zinc-400">Campus:</span>{' '}
                      <span className="font-medium text-zinc-800">{info.campusNombre}</span> · Cupo:{' '}
                      <span className="font-semibold text-zinc-900">{g.cupo_maximo}</span>
                    </p>

                    {info.horariosGrupo.length === 0 ? (
                      <p className="italic text-zinc-400">Sin horario asignado</p>
                    ) : (
                      <div className="space-y-1 pt-1">
                        {info.horariosGrupo.map((h) => {
                          const salon = salonesMap[Number(h.salon_id)]
                          return (
                            <div
                              key={h.horario_id}
                              className="flex items-center justify-between rounded-md bg-white px-2 py-1 text-[11px] ring-1 ring-zinc-200/80"
                            >
                              <span className="inline-flex items-center gap-1 font-medium text-zinc-800">
                                <Clock className="size-3 text-indigo-600" />
                                {h.dia_semana} {formatHora(h.hora_inicio)}–{formatHora(h.hora_fin)}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono text-zinc-600">
                                <DoorOpen className="size-3 text-zinc-400" />
                                {salon ? salon.nombre : `#${h.salon_id}`}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-1">
                    <span className="text-[11px] font-medium text-indigo-600">
                      {isSelected ? 'Mostrando alumnos abajo' : 'Clic para ver alumnos inscritos'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* SECCIÓN 2: LISTA DE ALUMNOS DEL GRUPO SELECCIONADO (CLE-73) */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {grupoSeleccionado
                ? `Alumnos Inscritos · ${grupoSeleccionado.clave_grupo} (#${grupoSeleccionado.grupo_id})`
                : 'Alumnos Inscritos en el Grupo'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Consulta de participantes registrados en el grupo seleccionado
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              placeholder="Buscar alumno o matrícula…"
              value={searchAlumno}
              onChange={(e) => setSearchAlumno(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {!grupoSeleccionado ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Users className="size-6 text-zinc-400" />
            <p className="mt-2 text-sm font-medium text-zinc-700">
              No hay un grupo seleccionado para mostrar alumnos
            </p>
          </div>
        ) : loadingAlumnos ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-indigo-600" />
            Consultando alumnos inscritos…
          </div>
        ) : alumnosError ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{alumnosError}</p>
          </div>
        ) : alumnosFiltrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <GraduationCap className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              No existen alumnos registrados en este grupo
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              Aún no hay estudiantes inscritos en {grupoSeleccionado.clave_grupo}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs text-zinc-500">
                  <th className="px-5 py-2.5 font-medium">Inscripción</th>
                  <th className="px-5 py-2.5 font-medium">Matrícula / ID</th>
                  <th className="px-5 py-2.5 font-medium">Alumno</th>
                  <th className="px-5 py-2.5 font-medium">Tipo / Carrera</th>
                  <th className="px-5 py-2.5 font-medium">Calif. Final</th>
                  <th className="px-5 py-2.5 font-medium">Estatus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {alumnosFiltrados.map((ins) => {
                  const alum = ins.alumno || alumnosMap[Number(ins.alumno_id)]
                  const est = ins.estatus || 'Inscrito'

                  return (
                    <tr key={ins.inscripcion_id} className="transition-colors hover:bg-zinc-50/70">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-zinc-500">
                        #{ins.inscripcion_id}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-medium text-zinc-800">
                        {alum?.matricula || `Alumno #${ins.alumno_id}`}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-zinc-900">
                        {nombreCompleto(alum) || `Alumno #${ins.alumno_id}`}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-zinc-600">
                        {alum?.tipo_alumno || '—'}
                        {alum?.carrera ? ` · ${alum.carrera}` : ''}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-zinc-800">
                        {ins.calificacion_final != null ? ins.calificacion_final : '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                            getBadgeEstatusInscripcion(est)
                          )}
                        >
                          {est}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default MisGrupos