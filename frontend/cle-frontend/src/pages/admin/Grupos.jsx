import { useState, useEffect } from 'react'
import {
  UsersRound,
  Plus,
  UserCheck,
  CalendarPlus,
  CalendarClock,
  Pencil,
  Eye,
  Power,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  DoorOpen,
  Clock,
  BookOpen,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { SelectorCampus } from '@/components/SelectorCampus'
import { SelectorPeriodo } from '@/components/SelectorPeriodo'

const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

function formatHora(horaStr) {
  if (!horaStr) return '—'
  return String(horaStr).slice(0, 5)
}

function nombreCompletoMaestro(m) {
  if (!m) return null
  return [m.nombre, m.apellido_paterno, m.apellido_materno].filter(Boolean).join(' ')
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

export function Grupos() {
  // Estado principal (GET /api/v1/grupos)
  const [grupos, setGrupos] = useState([])
  const [advertencias, setAdvertencias] = useState([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [limite] = useState(20)

  // Catálogos auxiliares para enriquecer y poblar selectores
  const [idiomas, setIdiomas] = useState([])
  const [niveles, setNiveles] = useState([])
  const [maestros, setMaestros] = useState([])
  const [salones, setSalones] = useState([])
  const [horarios, setHorarios] = useState([])
  const [campuses, setCampuses] = useState([])
  const [periodos, setPeriodos] = useState([])

  // Filtros sincronizados con query params de GET /api/v1/grupos
  const [periodoFilter, setPeriodoFilter] = useState('Todos')
  const [campusFilter, setCampusFilter] = useState('Todos')
  const [estatusFilter, setEstatusFilter] = useState('Todos')
  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [bannerMessage, setBannerMessage] = useState('')

  // Modales independientes (CLE-187, CLE-196, CLE-247, Edición, Detalle y Estatus)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [assignTeacherTarget, setAssignTeacherTarget] = useState(null) // Grupo preseleccionado o {}
  const [assignScheduleGroup, setAssignScheduleGroup] = useState(null)
  const [editingGroup, setEditingGroup] = useState(null)
  const [detailGroup, setDetailGroup] = useState(null)
  const [statusTargetGroup, setStatusTargetGroup] = useState(null)

  const cargarCatalogos = async () => {
    const [
      resIdiomas,
      resNiveles,
      resMaestros,
      resSalones,
      resHorarios,
      resCampus,
      resPeriodos,
    ] = await Promise.allSettled([
      api.get('/api/v1/idiomas', { skipAuthRedirect: true }),
      api.get('/api/v1/niveles', { skipAuthRedirect: true }),
      api.get('/api/v1/maestros', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
      api.get('/api/v1/salones', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
      api.get('/api/v1/horarios', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
      api.get('/api/v1/campus', { params: { pagina: 1, limite: 50 }, skipAuthRedirect: true }),
      api.get('/api/v1/periodos', { params: { pagina: 1, limite: 50 }, skipAuthRedirect: true }),
    ])

    if (resIdiomas.status === 'fulfilled') {
      setIdiomas(Array.isArray(resIdiomas.value.data?.idiomas) ? resIdiomas.value.data.idiomas : [])
    }
    if (resNiveles.status === 'fulfilled') {
      setNiveles(Array.isArray(resNiveles.value.data?.niveles) ? resNiveles.value.data.niveles : [])
    }
    if (resMaestros.status === 'fulfilled') {
      setMaestros(
        Array.isArray(resMaestros.value.data?.maestros) ? resMaestros.value.data.maestros : []
      )
    }
    if (resSalones.status === 'fulfilled') {
      setSalones(Array.isArray(resSalones.value.data?.salones) ? resSalones.value.data.salones : [])
    }
    if (resHorarios.status === 'fulfilled') {
      setHorarios(
        Array.isArray(resHorarios.value.data?.horarios) ? resHorarios.value.data.horarios : []
      )
    }
    if (resCampus.status === 'fulfilled') {
      setCampuses(Array.isArray(resCampus.value.data?.campus) ? resCampus.value.data.campus : [])
    }
    if (resPeriodos.status === 'fulfilled') {
      setPeriodos(
        Array.isArray(resPeriodos.value.data?.periodos) ? resPeriodos.value.data.periodos : []
      )
    }
  }

  const consultarGrupos = async (targetPage = pagina) => {
    setLoading(true)
    setLoadError('')
    try {
      const params = { pagina: targetPage, limite }
      if (estatusFilter !== 'Todos') params.estatus = estatusFilter
      if (periodoFilter !== 'Todos') params.periodo_id = Number(periodoFilter)
      if (campusFilter !== 'Todos') params.campus_id = Number(campusFilter)

      const res = await api.get('/api/v1/grupos', {
        params,
        skipAuthRedirect: true,
      })
      const data = res.data || {}
      const lista = Array.isArray(data.grupos) ? data.grupos : []

      setGrupos(lista)
      setTotal(Number(data.total ?? lista.length))
      setPagina(Number(data.pagina ?? targetPage))
      setAdvertencias(Array.isArray(data.advertencias) ? data.advertencias : [])
    } catch (err) {
      setLoadError(extractApiError(err, 'No se pudo obtener la oferta de grupos.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarCatalogos()
  }, [])

  useEffect(() => {
    consultarGrupos(1)
  }, [periodoFilter, campusFilter, estatusFilter])

  // Mapas de respaldo por ID
  const nivelesMap = Object.fromEntries(niveles.map((n) => [Number(n.nivel_id), n]))
  const idiomasMap = Object.fromEntries(idiomas.map((i) => [Number(i.idioma_id), i]))
  const maestrosMap = Object.fromEntries(maestros.map((m) => [Number(m.maestro_id), m]))
  const campusesMap = Object.fromEntries(campuses.map((c) => [Number(c.campus_id), c]))
  const periodosMap = Object.fromEntries(periodos.map((p) => [Number(p.periodo_id), p]))
  const salonesMap = Object.fromEntries(salones.map((s) => [Number(s.salon_id), s]))

  const resolverInfoGrupo = (g) => {
    const nivelObj = g.nivel || nivelesMap[Number(g.nivel_id)]
    const idiomaObj =
      nivelObj?.idioma || (nivelObj?.idioma_id ? idiomasMap[Number(nivelObj.idioma_id)] : null)
    const maestroObj = g.maestro || maestrosMap[Number(g.maestro_id)]
    const campusObj = g.campus || campusesMap[Number(g.campus_id)]
    const periodoObj = g.periodo || periodosMap[Number(g.periodo_id)]
    const horariosGrupo = horarios.filter((h) => Number(h.grupo_id) === Number(g.grupo_id))

    return {
      nivelNombre: nivelObj?.nombre || (g.nivel_id ? `Nivel #${g.nivel_id}` : '—'),
      idiomaNombre: idiomaObj?.nombre || '',
      maestroNombre:
        nombreCompletoMaestro(maestroObj) ||
        (g.maestro_id ? `Maestro #${g.maestro_id}` : 'Sin asignar'),
      campusNombre: campusObj?.nombre || (g.campus_id ? `#${g.campus_id}` : '—'),
      periodoNombre: periodoObj?.nombre || (g.periodo_id ? `Periodo #${g.periodo_id}` : '—'),
      periodoEstatus: periodoObj?.estatus || null,
      horariosGrupo,
    }
  }

  const filtrados = grupos.filter((g) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    const info = resolverInfoGrupo(g)
    const texto = [
      String(g.grupo_id || ''),
      g.clave_grupo || '',
      info.nivelNombre,
      info.idiomaNombre,
      info.maestroNombre,
      info.campusNombre,
      info.periodoNombre,
    ]
      .join(' ')
      .toLowerCase()

    return texto.includes(q)
  })

  const totalPages = Math.max(1, Math.ceil(total / limite))
  const gruposActivos = grupos.filter((g) => g.estatus === 'Activo').length
  const cupoTotal = grupos.reduce((acc, g) => acc + Number(g.cupo_maximo || 0), 0)

  const refrescarTodo = () => {
    cargarCatalogos()
    consultarGrupos(pagina)
  }

  return (
    <div className="space-y-6 p-8">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Grupos y Asignación Académica
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Registra grupos por periodo y campus, asigna docentes titulares y vincula sus horarios y salones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={refrescarTodo}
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
              setAssignTeacherTarget({})
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100"
          >
            <UserCheck className="size-4" />
            Asignar Maestro
          </button>

          <button
            type="button"
            onClick={() => {
              setBannerMessage('')
              setIsCreateOpen(true)
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <Plus className="size-4" />
            Registrar Grupo
          </button>
        </div>
      </div>

      {/* Tarjetas KPI */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
            <UsersRound className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Total de grupos</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{total}</p>
            <p className="mt-0.5 text-xs text-zinc-500">{gruposActivos} activos en esta vista</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <BookOpen className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Capacidad ofertada</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{cupoTotal}</p>
            <p className="mt-0.5 text-xs text-zinc-500">Lugares máximos en grupos listados</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200">
            <CalendarClock className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Sesiones programadas</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{horarios.length}</p>
            <p className="mt-0.5 text-xs text-zinc-500">Bloques vinculados a grupos</p>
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

      {/* Advertencias opcionales de microservicios externos */}
      {advertencias.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Aviso de enriquecimiento entre servicios:</p>
            <ul className="mt-0.5 list-disc pl-4">
              {advertencias.map((adv, idx) => (
                <li key={idx}>
                  {adv.servicio ? `[${adv.servicio}] ` : ''}
                  {adv.mensaje}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TABLA PRINCIPAL DE GRUPOS */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="space-y-3 border-b border-zinc-200 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                placeholder="Buscar clave, nivel, maestro o ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <SelectorPeriodo
                  id="filter-grupo-periodo"
                  label=""
                  value={periodoFilter}
                  onChange={setPeriodoFilter}
                  periodos={periodos}
                  includeAll
                  allLabel="Todos los periodos"
                />
              </div>

              <div className="w-48">
                <SelectorCampus
                  id="filter-grupo-campus"
                  label=""
                  value={campusFilter}
                  onChange={setCampusFilter}
                  campuses={campuses}
                  includeAll
                  allLabel="Todos los campus"
                />
              </div>
            </div>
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

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-indigo-600" />
            Consultando grupos registrados…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => consultarGrupos(pagina)}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Reintentar consulta
            </button>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <UsersRound className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              Sin grupos encontrados
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              No hay grupos que coincidan con los filtros seleccionados.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs text-zinc-500">
                    <th className="px-5 py-2.5 font-medium">ID / Clave</th>
                    <th className="px-5 py-2.5 font-medium">Idioma / Nivel</th>
                    <th className="px-5 py-2.5 font-medium">Maestro</th>
                    <th className="px-5 py-2.5 font-medium">Campus / Periodo</th>
                    <th className="px-5 py-2.5 font-medium">Horarios y Salones</th>
                    <th className="px-5 py-2.5 font-medium">Cupo</th>
                    <th className="px-5 py-2.5 font-medium">Estatus</th>
                    <th className="px-5 py-2.5 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filtrados.map((g) => {
                    const info = resolverInfoGrupo(g)
                    const isActivo = g.estatus === 'Activo'
                    const isCerrado = Boolean(g.fecha_cierre)

                    return (
                      <tr
                        key={g.grupo_id}
                        className={cn(
                          'transition-colors hover:bg-zinc-50/70',
                          !isActivo && 'bg-zinc-50/40'
                        )}
                      >
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="font-mono text-xs font-semibold text-zinc-900">
                            {g.clave_grupo}
                          </p>
                          <p className="font-mono text-[11px] text-zinc-400">#{g.grupo_id}</p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-5 min-w-7 items-center justify-center rounded-md bg-indigo-50 px-1.5 text-[11px] font-semibold text-indigo-700">
                              {info.nivelNombre}
                            </span>
                            {info.idiomaNombre && (
                              <span className="text-xs font-medium text-zinc-700">
                                {info.idiomaNombre}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="text-xs font-medium text-zinc-900">{info.maestroNombre}</p>
                          <p className="font-mono text-[11px] text-zinc-400">
                            maestro_id: {g.maestro_id}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="text-xs font-medium text-zinc-900">
                            Campus {info.campusNombre}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {info.periodoNombre}
                            {info.periodoEstatus && (
                              <span
                                className={cn(
                                  'ml-1 font-medium',
                                  info.periodoEstatus === 'Activo'
                                    ? 'text-emerald-600'
                                    : 'text-rose-600'
                                )}
                              >
                                · {info.periodoEstatus}
                              </span>
                            )}
                          </p>
                        </td>

                        {/* CA-03 de CLE-247: Horario y salón asignados visibles al consultar el grupo */}
                        <td className="px-5 py-3.5">
                          {info.horariosGrupo.length === 0 ? (
                            <span className="text-xs italic text-zinc-400">Sin horario asignado</span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {info.horariosGrupo.map((h) => {
                                const salon = salonesMap[Number(h.salon_id)]
                                return (
                                  <span
                                    key={h.horario_id}
                                    className="inline-flex items-center gap-1.5 text-xs text-zinc-700"
                                  >
                                    <span className="font-medium text-zinc-900">
                                      {h.dia_semana}
                                    </span>
                                    <span className="font-mono tabular-nums text-zinc-500">
                                      {formatHora(h.hora_inicio)}–{formatHora(h.hora_fin)}
                                    </span>
                                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600">
                                      {salon ? salon.nombre : `Salón #${h.salon_id}`}
                                    </span>
                                  </span>
                                )
                              })}
                            </div>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-xs font-medium tabular-nums text-zinc-700">
                          {g.cupo_maximo} lugares
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                              isActivo
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                                : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'
                            )}
                          >
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                isActivo ? 'bg-emerald-500' : 'bg-zinc-400'
                              )}
                            />
                            {isCerrado ? 'Cerrado' : g.estatus}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailGroup(g)}
                              title="Consultar grupo"
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600"
                            >
                              <Eye className="size-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isCerrado}
                              onClick={() => {
                                setBannerMessage('')
                                setAssignTeacherTarget(g)
                              }}
                              title="Asignar o cambiar maestro (CLE-196)"
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600 disabled:pointer-events-none disabled:opacity-40"
                            >
                              <UserCheck className="size-3.5" />
                              Maestro
                            </button>

                            <button
                              type="button"
                              disabled={isCerrado}
                              onClick={() => {
                                setBannerMessage('')
                                setAssignScheduleGroup(g)
                              }}
                              title="Asignar horario y salón (CLE-247)"
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600 disabled:pointer-events-none disabled:opacity-40"
                            >
                              <CalendarPlus className="size-3.5" />
                              Horario
                            </button>

                            <button
                              type="button"
                              disabled={isCerrado}
                              onClick={() => {
                                setBannerMessage('')
                                setEditingGroup(g)
                              }}
                              title="Editar datos del grupo"
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600 disabled:pointer-events-none disabled:opacity-40"
                            >
                              <Pencil className="size-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBannerMessage('')
                                setStatusTargetGroup(g)
                              }}
                              title={isActivo ? 'Inactivar grupo' : 'Activar grupo'}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
                                isActivo
                                  ? 'border-zinc-200 bg-white text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700'
                                  : 'border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100'
                              )}
                            >
                              <Power className="size-3.5" />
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/50 px-5 py-3 text-xs text-zinc-500">
              <p>
                Mostrando <span className="font-medium text-zinc-900">{filtrados.length}</span> de{' '}
                <span className="font-medium text-zinc-900">{total}</span> registros · Página{' '}
                <span className="font-medium text-zinc-900">{pagina}</span> de{' '}
                <span className="font-medium text-zinc-900">{totalPages}</span>
              </p>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagina <= 1 || loading}
                  onClick={() => consultarGrupos(pagina - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={pagina >= totalPages || loading}
                  onClick={() => consultarGrupos(pagina + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40"
                >
                  Siguiente
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* MODAL 1: REGISTRAR / EDITAR GRUPO (CLE-187 · CLE-192) */}
      {(isCreateOpen || editingGroup) && (
        <GrupoFormModal
          initialGroup={editingGroup}
          idiomas={idiomas}
          niveles={niveles}
          maestros={maestros}
          campuses={campuses}
          periodos={periodos}
          onClose={() => {
            setIsCreateOpen(false)
            setEditingGroup(null)
          }}
          onSuccess={(grupoGuardado, isEdit) => {
            setIsCreateOpen(false)
            setEditingGroup(null)
            setBannerMessage(
              isEdit
                ? `Grupo #${grupoGuardado.grupo_id} (${grupoGuardado.clave_grupo}) actualizado correctamente.`
                : `Grupo #${grupoGuardado.grupo_id} (${grupoGuardado.clave_grupo}) registrado correctamente.`
            )
            refrescarTodo()
          }}
        />
      )}

      {/* MODAL 2: ASIGNAR GRUPOS A MAESTROS (CLE-196 · CLE-198 · CLE-201) */}
      {assignTeacherTarget && (
        <AsignarMaestroModal
          grupos={grupos}
          maestros={maestros}
          horarios={horarios}
          initialGroupId={assignTeacherTarget.grupo_id || ''}
          onClose={() => setAssignTeacherTarget(null)}
          onSuccess={(grupoActualizado, maestroObj) => {
            setAssignTeacherTarget(null)
            const nombreDocente =
              nombreCompletoMaestro(maestroObj) || `Maestro #${grupoActualizado.maestro_id}`
            setBannerMessage(
              `Maestro ${nombreDocente} asignado al grupo ${grupoActualizado.clave_grupo} (#${grupoActualizado.grupo_id}).`
            )
            refrescarTodo()
          }}
        />
      )}

      {/* MODAL 3: ASIGNAR HORARIOS Y SALÓN A GRUPO (CLE-247) */}
      {assignScheduleGroup && (
        <AsignarHorarioGrupoModal
          grupo={assignScheduleGroup}
          salones={salones}
          onClose={() => setAssignScheduleGroup(null)}
          onSuccess={(diasCreados, salonObj) => {
            const clave = assignScheduleGroup.clave_grupo
            setAssignScheduleGroup(null)
            setBannerMessage(
              `Horario (${diasCreados.join(', ')}) en salón ${
                salonObj?.nombre || ''
              } asociado al grupo ${clave}.`
            )
            refrescarTodo()
          }}
        />
      )}

      {/* MODAL 4: DETALLE DEL GRUPO (GET /api/v1/grupos/:id + horarios asignados) */}
      {detailGroup && (
        <DetalleGrupoModal
          grupo={detailGroup}
          info={resolverInfoGrupo(detailGroup)}
          salonesMap={salonesMap}
          onClose={() => setDetailGroup(null)}
        />
      )}

      {/* MODAL 5: ACTIVAR / INACTIVAR GRUPO (PATCH /api/v1/grupos/:id/estatus) */}
      {statusTargetGroup && (
        <ConfirmarEstatusGrupoModal
          grupo={statusTargetGroup}
          onClose={() => setStatusTargetGroup(null)}
          onSuccess={(actualizado) => {
            setStatusTargetGroup(null)
            setBannerMessage(
              `El grupo ${actualizado.clave_grupo} pasó a estatus ${actualizado.estatus}.`
            )
            consultarGrupos(pagina)
          }}
        />
      )}
    </div>
  )
}

/* ============================================================================
   MODAL REGISTRAR / MODIFICAR GRUPO (CLE-187 · CLE-192)
   Sin validaciones en frontend: envía directo a POST / PATCH /api/v1/grupos
   ============================================================================ */
function GrupoFormModal({
  initialGroup = null,
  idiomas,
  niveles,
  maestros,
  campuses,
  periodos,
  onClose,
  onSuccess,
}) {
  const isEdit = Boolean(initialGroup)

  const initialNivel = niveles.find((n) => Number(n.nivel_id) === Number(initialGroup?.nivel_id))
  const [idiomaFilter, setIdiomaFilter] = useState(
    initialNivel?.idioma_id ? String(initialNivel.idioma_id) : 'Todos'
  )

  const [claveGrupo, setClaveGrupo] = useState(initialGroup?.clave_grupo || '')
  const [nivelId, setNivelId] = useState(initialGroup?.nivel_id ? String(initialGroup.nivel_id) : '')
  const [maestroId, setMaestroId] = useState(
    initialGroup?.maestro_id ? String(initialGroup.maestro_id) : ''
  )
  const [campusId, setCampusId] = useState(
    initialGroup?.campus_id ? Number(initialGroup.campus_id) : ''
  )
  const [periodoId, setPeriodoId] = useState(
    initialGroup?.periodo_id ? Number(initialGroup.periodo_id) : ''
  )
  const [cupoMaximo, setCupoMaximo] = useState(
    initialGroup?.cupo_maximo !== undefined ? String(initialGroup.cupo_maximo) : '25'
  )

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const nivelesFiltrados =
    idiomaFilter === 'Todos'
      ? niveles
      : niveles.filter((n) => Number(n.idioma_id) === Number(idiomaFilter))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      if (isEdit) {
        const payload = {}
        const claveLimpia = claveGrupo.trim()
        if (claveLimpia !== (initialGroup.clave_grupo || '')) payload.clave_grupo = claveLimpia
        if (Number(nivelId) !== Number(initialGroup.nivel_id)) {
          payload.nivel_id = nivelId ? Number(nivelId) : undefined
        }
        if (Number(maestroId) !== Number(initialGroup.maestro_id)) {
          payload.maestro_id = maestroId ? Number(maestroId) : undefined
        }
        if (Number(campusId) !== Number(initialGroup.campus_id)) {
          payload.campus_id = campusId ? Number(campusId) : undefined
        }
        if (Number(periodoId) !== Number(initialGroup.periodo_id)) {
          payload.periodo_id = periodoId ? Number(periodoId) : undefined
        }
        if (Number(cupoMaximo) !== Number(initialGroup.cupo_maximo)) {
          payload.cupo_maximo = cupoMaximo !== '' ? Number(cupoMaximo) : undefined
        }

        if (Object.keys(payload).length === 0) {
          onClose()
          return
        }

        const res = await api.patch(`/api/v1/grupos/${initialGroup.grupo_id}`, payload, {
          skipAuthRedirect: true,
        })
        const updated = res.data?.grupo || res.data || {}
        onSuccess(
          {
            ...initialGroup,
            ...payload,
            ...updated,
            grupo_id: initialGroup.grupo_id,
          },
          true
        )
      } else {
        const payload = {
          clave_grupo: claveGrupo.trim(),
          nivel_id: nivelId !== '' ? Number(nivelId) : undefined,
          maestro_id: maestroId !== '' ? Number(maestroId) : undefined,
          campus_id: campusId !== '' ? Number(campusId) : undefined,
          periodo_id: periodoId !== '' ? Number(periodoId) : undefined,
          cupo_maximo: cupoMaximo !== '' ? Number(cupoMaximo) : undefined,
        }

        const res = await api.post('/api/v1/grupos', payload, {
          skipAuthRedirect: true,
        })
        const created = res.data?.grupo || res.data || {}
        onSuccess(
          {
            grupo_id: created.grupo_id ?? Date.now(),
            clave_grupo: created.clave_grupo ?? payload.clave_grupo,
            nivel_id: created.nivel_id ?? payload.nivel_id,
            maestro_id: created.maestro_id ?? payload.maestro_id,
            campus_id: created.campus_id ?? payload.campus_id,
            periodo_id: created.periodo_id ?? payload.periodo_id,
            cupo_maximo: created.cupo_maximo ?? payload.cupo_maximo,
            estatus: created.estatus ?? 'Activo',
          },
          false
        )
      }
    } catch (err) {
      setError(
        extractApiError(
          err,
          isEdit ? 'No se pudo modificar el grupo.' : 'No se pudo registrar el grupo.'
        )
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {isEdit ? `Modificar Grupo #${initialGroup.grupo_id}` : 'Registrar Nuevo Grupo'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Completa la clave del grupo y sus relaciones de periodo, campus, nivel y docente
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
          <div className="max-h-[75vh] space-y-4 overflow-y-auto px-6 py-5">
            {/* Clave y Cupo */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="grupo-clave" className="text-xs font-medium text-zinc-700">
                  Clave del grupo <span className="text-rose-600">*</span>
                </label>
                <input
                  id="grupo-clave"
                  autoFocus
                  placeholder="Ej. ING-A1-01"
                  value={claveGrupo}
                  onChange={(e) => {
                    setClaveGrupo(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm uppercase text-zinc-900 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="grupo-cupo" className="text-xs font-medium text-zinc-700">
                  Cupo máximo <span className="text-rose-600">*</span>
                </label>
                <input
                  id="grupo-cupo"
                  type="number"
                  placeholder="25"
                  value={cupoMaximo}
                  onChange={(e) => {
                    setCupoMaximo(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {/* Filtro rápido de idioma + Nivel */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="grupo-idioma" className="text-xs font-medium text-zinc-700">
                  Filtrar por idioma
                </label>
                <select
                  id="grupo-idioma"
                  value={idiomaFilter}
                  onChange={(e) => {
                    setIdiomaFilter(e.target.value)
                    setNivelId('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="Todos">Todos los idiomas</option>
                  {idiomas.map((i) => (
                    <option key={i.idioma_id} value={i.idioma_id}>
                      #{i.idioma_id} · {i.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="grupo-nivel" className="text-xs font-medium text-zinc-700">
                  Nivel <span className="text-rose-600">*</span>
                </label>
                <select
                  id="grupo-nivel"
                  value={nivelId}
                  onChange={(e) => {
                    setNivelId(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Selecciona nivel…</option>
                  {nivelesFiltrados.map((n) => (
                    <option key={n.nivel_id} value={n.nivel_id}>
                      #{n.nivel_id} · {n.nombre}
                      {n.idioma?.nombre ? ` (${n.idioma.nombre})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Periodo y Campus con los selectores reutilizables */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectorPeriodo
                id="grupo-periodo"
                label="Periodo escolar"
                required
                includeAll
                allLabel="Selecciona periodo…"
                value={periodoId === '' ? 'Todos' : periodoId}
                periodos={periodos}
                onChange={(val) => {
                  setPeriodoId(val === 'Todos' ? '' : Number(val))
                  if (error) setError('')
                }}
              />

              <SelectorCampus
                id="grupo-campus"
                label="Campus"
                required
                includeAll
                allLabel="Selecciona campus…"
                value={campusId === '' ? 'Todos' : campusId}
                campuses={campuses}
                onChange={(val) => {
                  setCampusId(val === 'Todos' ? '' : Number(val))
                  if (error) setError('')
                }}
              />
            </div>

            {/* Maestro asignado */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="grupo-maestro" className="text-xs font-medium text-zinc-700">
                Maestro titular <span className="text-rose-600">*</span>
              </label>
              <select
                id="grupo-maestro"
                value={maestroId}
                onChange={(e) => {
                  setMaestroId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un maestro…</option>
                {maestros.map((m) => (
                  <option key={m.maestro_id} value={m.maestro_id}>
                    #{m.maestro_id} · {nombreCompletoMaestro(m)}
                    {m.especialidad ? ` (${m.especialidad})` : ''} · {m.estatus}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="size-4 shrink-0" />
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
              {isEdit ? 'Guardar Cambios' : 'Registrar Grupo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================================
   MODAL ASIGNAR GRUPOS A MAESTROS (CLE-196 · CLE-198 · CLE-201)
   ============================================================================ */
function AsignarMaestroModal({
  grupos,
  maestros,
  horarios,
  initialGroupId = '',
  onClose,
  onSuccess,
}) {
  const [selectedGroupId, setSelectedGroupId] = useState(
    initialGroupId ? String(initialGroupId) : ''
  )
  const grupoActual = grupos.find((g) => Number(g.grupo_id) === Number(selectedGroupId))

  const [selectedMaestroId, setSelectedMaestroId] = useState(
    grupoActual?.maestro_id ? String(grupoActual.maestro_id) : ''
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleGroupChange = (newId) => {
    setSelectedGroupId(newId)
    setError('')
    const g = grupos.find((item) => Number(item.grupo_id) === Number(newId))
    setSelectedMaestroId(g?.maestro_id ? String(g.maestro_id) : '')
  }

  const maestroSeleccionado = maestros.find(
    (m) => Number(m.maestro_id) === Number(selectedMaestroId)
  )
  const horariosGrupoSeleccionado = horarios.filter(
    (h) => Number(h.grupo_id) === Number(selectedGroupId)
  )

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!selectedGroupId) {
      setError('Selecciona un grupo para asignar el maestro.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        maestro_id: selectedMaestroId !== '' ? Number(selectedMaestroId) : undefined,
      }
      const res = await api.patch(`/api/v1/grupos/${Number(selectedGroupId)}`, payload, {
        skipAuthRedirect: true,
      })
      const updated = res.data?.grupo || res.data || {}
      onSuccess(
        {
          ...(grupoActual || {}),
          ...payload,
          ...updated,
          grupo_id: Number(selectedGroupId),
        },
        maestroSeleccionado
      )
    } catch (err) {
      setError(extractApiError(err, 'No se pudo asignar el maestro al grupo.'))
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
              Asignar Grupo a Maestro
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Vincula un docente titular verificando disponibilidad y estatus activo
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
              <label htmlFor="asig-grupo" className="text-xs font-medium text-zinc-700">
                Grupo <span className="text-rose-600">*</span>
              </label>
              <select
                id="asig-grupo"
                value={selectedGroupId}
                onChange={(e) => handleGroupChange(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un grupo…</option>
                {grupos.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>
                    #{g.grupo_id} · {g.clave_grupo} ({g.estatus})
                  </option>
                ))}
              </select>
            </div>

            {grupoActual && (
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs text-zinc-600">
                <p className="font-semibold text-zinc-800">
                  Horario del grupo {grupoActual.clave_grupo}:
                </p>
                {horariosGrupoSeleccionado.length === 0 ? (
                  <p className="mt-0.5 text-zinc-500">Sin bloques de horario registrados aún.</p>
                ) : (
                  <p className="mt-0.5 font-mono text-zinc-700">
                    {horariosGrupoSeleccionado
                      .map(
                        (h) =>
                          `${h.dia_semana} ${formatHora(h.hora_inicio)}–${formatHora(h.hora_fin)}`
                      )
                      .join(' · ')}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="asig-maestro" className="text-xs font-medium text-zinc-700">
                Maestro a asignar <span className="text-rose-600">*</span>
              </label>
              <select
                id="asig-maestro"
                value={selectedMaestroId}
                onChange={(e) => {
                  setSelectedMaestroId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un maestro…</option>
                {maestros.map((m) => (
                  <option key={m.maestro_id} value={m.maestro_id}>
                    #{m.maestro_id} · {nombreCompletoMaestro(m)} ({m.estatus})
                  </option>
                ))}
              </select>
            </div>

            {maestroSeleccionado && (
              <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs">
                <span className="text-zinc-500">Estatus del docente seleccionado:</span>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 font-medium',
                    maestroSeleccionado.estatus === 'Activo'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  )}
                >
                  {maestroSeleccionado.estatus}
                </span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="size-4 shrink-0" />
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
              Confirmar Asignación
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================================
   MODAL ASIGNAR HORARIOS Y SALÓN A GRUPO EXISTENTE (CLE-247)
   ============================================================================ */
function AsignarHorarioGrupoModal({ grupo, salones, onClose, onSuccess }) {
  const salonesCampus = salones.filter((s) => Number(s.campus_id) === Number(grupo.campus_id))
  const listaSalones = salonesCampus.length > 0 ? salonesCampus : salones

  const [salonId, setSalonId] = useState(
    listaSalones[0]?.salon_id ? String(listaSalones[0].salon_id) : ''
  )
  const [diasSeleccionados, setDiasSeleccionados] = useState(['Lunes'])
  const [horaInicio, setHoraInicio] = useState('08:00')
  const [horaFin, setHoraFin] = useState('10:00')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const toggleDia = (dia) => {
    setError('')
    setDiasSeleccionados((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    const diasAEnviar = diasSeleccionados.length > 0 ? diasSeleccionados : ['']
    const creados = []

    try {
      for (const dia of diasAEnviar) {
        const payload = {
          grupo_id: Number(grupo.grupo_id),
          salon_id: salonId !== '' ? Number(salonId) : undefined,
          dia_semana: dia,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
        }
        await api.post('/api/v1/horarios', payload, { skipAuthRedirect: true })
        creados.push(dia)
      }

      const salonObj = salones.find((s) => Number(s.salon_id) === Number(salonId))
      onSuccess(creados, salonObj)
    } catch (err) {
      setError(extractApiError(err, 'No se pudo asignar el horario al grupo.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Asignar Horario · {grupo.clave_grupo}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Asocia salón y bloques horarios al grupo #{grupo.grupo_id}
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
              <label htmlFor="grp-hor-salon" className="text-xs font-medium text-zinc-700">
                Salón <span className="text-rose-600">*</span>
              </label>
              <select
                id="grp-hor-salon"
                value={salonId}
                onChange={(e) => {
                  setSalonId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un salón…</option>
                {listaSalones.map((s) => (
                  <option key={s.salon_id} value={s.salon_id}>
                    #{s.salon_id} · {s.nombre} — Campus {s.campus_nombre || `#${s.campus_id}`} (
                    {s.capacidad} lugares · {s.estatus})
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-medium text-zinc-700">
                Días de clase <span className="text-rose-600">*</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {DIAS_SEMANA.map((dia) => {
                  const active = diasSeleccionados.includes(dia)
                  return (
                    <button
                      key={dia}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDia(dia)}
                      className={cn(
                        'h-9 rounded-lg border px-3 text-xs font-medium transition-colors',
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/20'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                      )}
                    >
                      {dia}
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="grp-hor-inicio" className="text-xs font-medium text-zinc-700">
                  Hora de inicio <span className="text-rose-600">*</span>
                </label>
                <input
                  id="grp-hor-inicio"
                  type="time"
                  value={horaInicio}
                  onChange={(e) => {
                    setHoraInicio(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="grp-hor-fin" className="text-xs font-medium text-zinc-700">
                  Hora de término <span className="text-rose-600">*</span>
                </label>
                <input
                  id="grp-hor-fin"
                  type="time"
                  value={horaFin}
                  onChange={(e) => {
                    setHoraFin(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm tabular-nums text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="size-4 shrink-0" />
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
              Asociar Horario
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ============================================================================
   MODAL DETALLE DE GRUPO (GET /api/v1/grupos/:id + Horarios y Salón CLE-247)
   ============================================================================ */
function DetalleGrupoModal({ grupo, info, salonesMap, onClose }) {
  const [detalle, setDetalle] = useState(grupo)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const cargar = async () => {
      try {
        const res = await api.get(`/api/v1/grupos/${grupo.grupo_id}`, {
          skipAuthRedirect: true,
        })
        if (!active) return
        if (res.data?.grupo) setDetalle(res.data.grupo)
      } catch {
        // Conserva los datos ya disponibles
      } finally {
        if (active) setLoading(false)
      }
    }
    cargar()
    return () => {
      active = false
    }
  }, [grupo.grupo_id])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Grupo {detalle.clave_grupo} <span className="font-mono text-xs text-zinc-400">#{detalle.grupo_id}</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">Ficha académica y programación asignada</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5 text-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500">
              <Loader2 className="size-4 animate-spin text-indigo-600" />
              Consultando grupo…
            </div>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
                <div>
                  <dt className="text-xs text-zinc-500">Idioma / Nivel</dt>
                  <dd className="mt-0.5 font-semibold text-zinc-900">
                    {info.idiomaNombre ? `${info.idiomaNombre} · ` : ''}
                    {info.nivelNombre}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Cupo máximo</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-zinc-900">
                    {detalle.cupo_maximo} lugares
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Maestro titular</dt>
                  <dd className="mt-0.5 font-medium text-zinc-900">{info.maestroNombre}</dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Campus / Periodo</dt>
                  <dd className="mt-0.5 font-medium text-zinc-900">
                    Campus {info.campusNombre} · {info.periodoNombre}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-zinc-700">
                  Horarios y salones asignados ({info.horariosGrupo.length})
                </h3>
                {info.horariosGrupo.length === 0 ? (
                  <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs text-zinc-500">
                    Este grupo aún no tiene horarios ni salones asociados.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                    {info.horariosGrupo.map((h) => {
                      const salon = salonesMap[Number(h.salon_id)]
                      return (
                        <div
                          key={h.horario_id}
                          className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Clock className="size-3.5 text-indigo-600" />
                            <span className="font-semibold text-zinc-900">{h.dia_semana}</span>
                            <span className="font-mono tabular-nums text-zinc-600">
                              {formatHora(h.hora_inicio)} – {formatHora(h.hora_fin)}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-zinc-700">
                            <DoorOpen className="size-3 text-zinc-500" />
                            {salon
                              ? `${salon.nombre} (${salon.campus_nombre || ''})`
                              : `Salón #${h.salon_id}`}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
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

/* ============================================================================
   MODAL ACTIVAR / INACTIVAR GRUPO (PATCH /api/v1/grupos/:id/estatus)
   ============================================================================ */
function ConfirmarEstatusGrupoModal({ grupo, onClose, onSuccess }) {
  const isInactivar = grupo.estatus === 'Activo'
  const nextStatus = isInactivar ? 'Inactivo' : 'Activo'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleConfirm = async () => {
    setSubmitting(true)
    setError('')
    try {
      const res = await api.patch(
        `/api/v1/grupos/${grupo.grupo_id}/estatus`,
        { estatus: nextStatus },
        { skipAuthRedirect: true }
      )
      const updated = res.data?.grupo || res.data || {}
      onSuccess({
        ...grupo,
        ...updated,
        grupo_id: grupo.grupo_id,
        estatus: updated.estatus ?? nextStatus,
      })
    } catch (err) {
      setError(extractApiError(err, 'No se pudo cambiar el estatus del grupo.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start gap-3.5 px-6 pt-6 pb-4">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full',
              isInactivar ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
            )}
          >
            <AlertTriangle className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-zinc-900">
              {isInactivar
                ? `¿Inactivar grupo ${grupo.clave_grupo}?`
                : `¿Activar grupo ${grupo.clave_grupo}?`}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              {isInactivar
                ? 'El grupo dejará de aceptar nuevas inscripciones mientras permanezca inactivo.'
                : 'El grupo volverá a estar habilitado para inscripciones y operación académica.'}
            </p>

            {error && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertCircle className="size-4 shrink-0" />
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
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors disabled:opacity-50',
              isInactivar ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
            )}
          >
            {submitting && <Loader2 className="size-3.5 animate-spin" />}
            {isInactivar ? 'Confirmar inactivación' : 'Confirmar activación'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default Grupos