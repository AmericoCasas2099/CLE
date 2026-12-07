import { useState, useEffect } from 'react'
import {
  CalendarClock,
  CalendarPlus,
  Pencil,
  Eye,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  DoorOpen,
  UsersRound,
  ArrowRight,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const DIA_BADGE_STYLES = {
  Lunes: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  Martes: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Miércoles: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Jueves: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  Viernes: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  Sábado: 'bg-zinc-100 text-zinc-700 ring-zinc-500/20',
}

function formatHora(horaStr) {
  if (!horaStr) return '—'
  return String(horaStr).slice(0, 5)
}

function toInputTime(horaStr) {
  if (!horaStr) return ''
  return String(horaStr).slice(0, 5)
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

export function Horarios() {
  const [horarios, setHorarios] = useState([])
  const [grupos, setGrupos] = useState([])
  const [salones, setSalones] = useState([])

  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [limite] = useState(20)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [bannerMessage, setBannerMessage] = useState('')

  // Filtros sincronizados con query params de GET /api/v1/horarios
  const [diaFilter, setDiaFilter] = useState('Todos')
  const [grupoFilter, setGrupoFilter] = useState('Todos')
  const [salonFilter, setSalonFilter] = useState('Todos')
  const [search, setSearch] = useState('')

  // Modales CRUD
  const [detailHorario, setDetailHorario] = useState(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingHorario, setEditingHorario] = useState(null)

  const cargarCatalogosAuxiliares = async () => {
    const [resGrupos, resSalones] = await Promise.allSettled([
      api.get('/api/v1/grupos', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
      api.get('/api/v1/salones', { params: { pagina: 1, limite: 100 }, skipAuthRedirect: true }),
    ])

    if (resGrupos.status === 'fulfilled') {
      const lista = resGrupos.value.data?.grupos
      setGrupos(Array.isArray(lista) ? lista : [])
    }
    if (resSalones.status === 'fulfilled') {
      const lista = resSalones.value.data?.salones
      setSalones(Array.isArray(lista) ? lista : [])
    }
  }

  const consultarHorarios = async (targetPage = pagina) => {
    setLoading(true)
    setLoadError('')
    try {
      const params = { pagina: targetPage, limite }
      if (diaFilter !== 'Todos') params.dia_semana = diaFilter
      if (grupoFilter !== 'Todos') params.grupo_id = Number(grupoFilter)
      if (salonFilter !== 'Todos') params.salon_id = Number(salonFilter)

      const res = await api.get('/api/v1/horarios', {
        params,
        skipAuthRedirect: true,
      })
      const data = res.data || {}
      const lista = Array.isArray(data.horarios) ? data.horarios : []

      setHorarios(lista)
      setTotal(Number(data.total ?? lista.length))
      setPagina(Number(data.pagina ?? targetPage))
    } catch (err) {
      setLoadError(
        extractApiError(err, 'No se pudo obtener la lista de horarios desde el servidor.')
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarCatalogosAuxiliares()
  }, [])

  useEffect(() => {
    consultarHorarios(1)
  }, [diaFilter, grupoFilter, salonFilter])

  const gruposMap = Object.fromEntries(grupos.map((g) => [Number(g.grupo_id), g]))
  const salonesMap = Object.fromEntries(salones.map((s) => [Number(s.salon_id), s]))

  const filtrados = horarios.filter((h) => {
    const q = search.trim().toLowerCase()
    if (!q) return true

    const grupo = gruposMap[Number(h.grupo_id)]
    const salon = salonesMap[Number(h.salon_id)]
    const texto = [
      String(h.horario_id || ''),
      String(h.grupo_id || ''),
      grupo?.clave_grupo || '',
      grupo?.periodo?.nombre || '',
      salon?.nombre || '',
      salon?.campus_nombre || '',
      h.dia_semana || '',
    ]
      .join(' ')
      .toLowerCase()

    return texto.includes(q)
  })

  const totalPages = Math.max(1, Math.ceil(total / limite))
  const gruposConHorario = new Set(horarios.map((h) => Number(h.grupo_id))).size
  const salonesEnUso = new Set(horarios.map((h) => Number(h.salon_id))).size

  const handleCreated = (mensajeResumen) => {
    setIsCreateOpen(false)
    setBannerMessage(mensajeResumen)
    consultarHorarios(1)
  }

  const handleUpdated = (horarioActualizado) => {
    setHorarios((prev) =>
      prev.map((h) =>
        h.horario_id === horarioActualizado.horario_id ? horarioActualizado : h
      )
    )
    setEditingHorario(null)
    setBannerMessage(
      `Horario #${horarioActualizado.horario_id} (${horarioActualizado.dia_semana} ${formatHora(
        horarioActualizado.hora_inicio
      )}–${formatHora(horarioActualizado.hora_fin)}) actualizado correctamente.`
    )
    consultarHorarios(pagina)
  }

  return (
    <div className="space-y-6 p-8">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Horarios de Clase
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Programa días, bloques horarios y salones para los grupos activos sin empalmes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              cargarCatalogosAuxiliares()
              consultarHorarios(pagina)
            }}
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
            <CalendarPlus className="size-4" />
            Registrar Horario
          </button>
        </div>
      </div>

      {/* Tarjetas KPI de resumen */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
            <CalendarClock className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Bloques registrados</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{total}</p>
            <p className="mt-0.5 text-xs text-zinc-500">Sesiones semanales en sistema</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <UsersRound className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Grupos programados</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {gruposConHorario}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">De {grupos.length} grupos disponibles</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200">
            <DoorOpen className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Salones ocupados</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{salonesEnUso}</p>
            <p className="mt-0.5 text-xs text-zinc-500">De {salones.length} salones registrados</p>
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

      {/* TABLA DE CONSULTA DE HORARIOS (CLE-231) */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="space-y-3 border-b border-zinc-200 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                placeholder="Buscar por grupo, salón, campus o ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por grupo"
                value={grupoFilter}
                onChange={(e) => setGrupoFilter(e.target.value)}
                className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Todos">Todos los grupos</option>
                {grupos.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>
                    #{g.grupo_id} · {g.clave_grupo}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por salón"
                value={salonFilter}
                onChange={(e) => setSalonFilter(e.target.value)}
                className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Todos">Todos los salones</option>
                {salones.map((s) => (
                  <option key={s.salon_id} value={s.salon_id}>
                    #{s.salon_id} · {s.nombre} ({s.campus_nombre || `Campus #${s.campus_id}`})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pestañas por día de la semana */}
          <div className="inline-flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-1">
            {['Todos', ...DIAS_SEMANA].map((dia) => (
              <button
                key={dia}
                type="button"
                onClick={() => setDiaFilter(dia)}
                className={cn(
                  'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                  diaFilter === dia
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                )}
              >
                {dia}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="size-4 animate-spin text-indigo-600" />
            Consultando horarios registrados…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => consultarHorarios(pagina)}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Reintentar consulta
            </button>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <CalendarClock className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              Sin horarios registrados
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              No hay sesiones programadas que coincidan con los filtros seleccionados.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs text-zinc-500">
                    <th className="px-5 py-2.5 font-medium">ID</th>
                    <th className="px-5 py-2.5 font-medium">Día</th>
                    <th className="px-5 py-2.5 font-medium">Horario</th>
                    <th className="px-5 py-2.5 font-medium">Grupo / Periodo</th>
                    <th className="px-5 py-2.5 font-medium">Salón / Campus</th>
                    <th className="px-5 py-2.5 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filtrados.map((h) => {
                    const grupo = gruposMap[Number(h.grupo_id)]
                    const salon = salonesMap[Number(h.salon_id)]
                    const periodoNombre = grupo?.periodo?.nombre
                    const periodoEstatus = grupo?.periodo?.estatus

                    return (
                      <tr key={h.horario_id} className="transition-colors hover:bg-zinc-50/70">
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium text-zinc-500">
                          #{h.horario_id}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                              DIA_BADGE_STYLES[h.dia_semana] ||
                                'bg-zinc-100 text-zinc-700 ring-zinc-500/20'
                            )}
                          >
                            {h.dia_semana}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-zinc-900">
                            <Clock className="size-3.5 text-indigo-500" />
                            <span>{formatHora(h.hora_inicio)}</span>
                            <ArrowRight className="size-3 text-zinc-400" />
                            <span>{formatHora(h.hora_fin)}</span>
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="font-mono text-xs font-semibold text-zinc-900">
                            {grupo ? `${grupo.clave_grupo}` : `Grupo #${h.grupo_id}`}
                            <span className="ml-1.5 font-normal text-zinc-400">
                              (#{h.grupo_id})
                            </span>
                          </p>
                          {periodoNombre && (
                            <p className="mt-0.5 text-xs text-zinc-500">
                              Periodo {periodoNombre}
                              {periodoEstatus && (
                                <span
                                  className={cn(
                                    'ml-1.5 font-medium',
                                    periodoEstatus === 'Activo'
                                      ? 'text-emerald-600'
                                      : 'text-rose-600'
                                  )}
                                >
                                  · {periodoEstatus}
                                </span>
                              )}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <p className="text-xs font-semibold text-zinc-900">
                            {salon ? salon.nombre : `Salón #${h.salon_id}`}
                            <span className="ml-1.5 font-mono font-normal text-zinc-400">
                              (#{h.salon_id})
                            </span>
                          </p>
                          {salon && (
                            <p className="mt-0.5 text-xs text-zinc-500">
                              Campus {salon.campus_nombre || `#${salon.campus_id}`} ·{' '}
                              {salon.capacidad} lugares
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailHorario(h)}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600"
                            >
                              <Eye className="size-3.5" />
                              Detalle
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBannerMessage('')
                                setEditingHorario(h)
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600"
                            >
                              <Pencil className="size-3.5" />
                              Editar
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
                  onClick={() => consultarHorarios(pagina - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={pagina >= totalPages || loading}
                  onClick={() => consultarHorarios(pagina + 1)}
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

      {/* MODAL DETALLE (GET /api/v1/horarios/:id) */}
      {detailHorario && (
        <DetalleHorarioModal
          horario={detailHorario}
          grupo={gruposMap[Number(detailHorario.grupo_id)]}
          salon={salonesMap[Number(detailHorario.salon_id)]}
          onClose={() => setDetailHorario(null)}
        />
      )}

      {/* MODAL REGISTRAR HORARIO (CLE-219 · CA-01, CA-02, CA-03 y CLE-315) */}
      {isCreateOpen && (
        <RegistrarHorarioModal
          grupos={grupos}
          salones={salones}
          onClose={() => setIsCreateOpen(false)}
          onSuccess={handleCreated}
        />
      )}

      {/* MODAL MODIFICAR HORARIO (CLE-240) */}
      {editingHorario && (
        <ModificarHorarioModal
          horario={editingHorario}
          grupos={grupos}
          salones={salones}
          onClose={() => setEditingHorario(null)}
          onSuccess={handleUpdated}
        />
      )}
    </div>
  )
}

function DetalleHorarioModal({ horario, grupo, salon, onClose }) {
  const [detalle, setDetalle] = useState(horario)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const fetchDetalle = async () => {
      try {
        const res = await api.get(`/api/v1/horarios/${horario.horario_id}`, {
          skipAuthRedirect: true,
        })
        if (!active) return
        if (res.data?.horario) setDetalle(res.data.horario)
      } catch {
        // Conserva fila local si falla
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchDetalle()
    return () => {
      active = false
    }
  }, [horario.horario_id])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Horario #{detalle.horario_id}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">Detalle de sesión programada</p>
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
              Consultando horario…
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
              <div>
                <dt className="text-xs text-zinc-500">Día de clase</dt>
                <dd className="mt-0.5 font-semibold text-zinc-900">{detalle.dia_semana}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Bloque horario</dt>
                <dd className="mt-0.5 font-mono font-semibold text-zinc-900">
                  {formatHora(detalle.hora_inicio)} – {formatHora(detalle.hora_fin)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Grupo</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">
                  {grupo ? `${grupo.clave_grupo} (#${detalle.grupo_id})` : `#${detalle.grupo_id}`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Salón</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">
                  {salon
                    ? `${salon.nombre} · ${salon.campus_nombre} (#${detalle.salon_id})`
                    : `#${detalle.salon_id}`}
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

function RegistrarHorarioModal({ grupos, salones, onClose, onSuccess }) {
  const [grupoId, setGrupoId] = useState(grupos[0]?.grupo_id ? String(grupos[0].grupo_id) : '')
  const [salonId, setSalonId] = useState(salones[0]?.salon_id ? String(salones[0].salon_id) : '')
  const [diasSeleccionados, setDiasSeleccionados] = useState(['Lunes'])
  const [horaInicio, setHoraInicio] = useState('08:00')
  const [horaFin, setHoraFin] = useState('10:00')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const grupoSeleccionado = grupos.find((g) => Number(g.grupo_id) === Number(grupoId))
  const periodoInactivo =
    grupoSeleccionado?.periodo && grupoSeleccionado.periodo.estatus !== 'Activo'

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
          grupo_id: grupoId ? Number(grupoId) : undefined,
          salon_id: salonId ? Number(salonId) : undefined,
          dia_semana: dia,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
        }
        await api.post('/api/v1/horarios', payload, { skipAuthRedirect: true })
        creados.push(dia)
      }

      onSuccess(
        `Horario registrado para ${creados.join(', ')} (${horaInicio}–${horaFin}).`
      )
    } catch (err) {
      const msgBackend = extractApiError(err, 'No se pudo registrar el horario.')
      if (creados.length > 0) {
        setError(
          `Se registró ${creados.join(', ')}, pero falló el siguiente día: ${msgBackend}`
        )
      } else {
        setError(msgBackend)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Registrar Horario</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Asigna grupo, salón, días de clase y bloque horario (07:00 – 21:00)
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
            {/* Selector de Grupo (incluye periodo y estatus para probar CLE-315) */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-horario-grupo" className="text-xs font-medium text-zinc-700">
                Grupo <span className="text-rose-600">*</span>
              </label>
              <select
                id="reg-horario-grupo"
                value={grupoId}
                onChange={(e) => {
                  setGrupoId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un grupo…</option>
                {grupos.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>
                    #{g.grupo_id} · {g.clave_grupo}
                    {g.periodo ? ` (Periodo ${g.periodo.nombre} · ${g.periodo.estatus})` : ''}
                    {g.campus?.nombre ? ` · Campus ${g.campus.nombre}` : ''}
                  </option>
                ))}
              </select>
              {periodoInactivo && (
                <p className="text-xs font-medium text-amber-700">
                  Nota: El periodo de este grupo está {grupoSeleccionado.periodo.estatus}.
                </p>
              )}
            </div>

            {/* Selector de Salón */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-horario-salon" className="text-xs font-medium text-zinc-700">
                Salón <span className="text-rose-600">*</span>
              </label>
              <select
                id="reg-horario-salon"
                value={salonId}
                onChange={(e) => {
                  setSalonId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Selecciona un salón…</option>
                {salones.map((s) => (
                  <option key={s.salon_id} value={s.salon_id}>
                    #{s.salon_id} · {s.nombre} — Campus {s.campus_nombre || `#${s.campus_id}`} (
                    {s.capacidad} lugares · {s.estatus})
                  </option>
                ))}
              </select>
            </div>

            {/* Selección múltiple de días (CA-01) */}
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

            {/* Horas de inicio y término */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="reg-horario-inicio" className="text-xs font-medium text-zinc-700">
                  Hora de inicio <span className="text-rose-600">*</span>
                </label>
                <input
                  id="reg-horario-inicio"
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
                <label htmlFor="reg-horario-fin" className="text-xs font-medium text-zinc-700">
                  Hora de término <span className="text-rose-600">*</span>
                </label>
                <input
                  id="reg-horario-fin"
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
              Registrar Horario
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ModificarHorarioModal({ horario, grupos, salones, onClose, onSuccess }) {
  const [grupoId, setGrupoId] = useState(String(horario.grupo_id ?? ''))
  const [salonId, setSalonId] = useState(String(horario.salon_id ?? ''))
  const [diaSemana, setDiaSemana] = useState(horario.dia_semana || 'Lunes')
  const [horaInicio, setHoraInicio] = useState(toInputTime(horario.hora_inicio))
  const [horaFin, setHoraFin] = useState(toInputTime(horario.hora_fin))

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const payload = {}
      if (Number(grupoId) !== Number(horario.grupo_id)) payload.grupo_id = Number(grupoId)
      if (Number(salonId) !== Number(horario.salon_id)) payload.salon_id = Number(salonId)
      if (diaSemana !== horario.dia_semana) payload.dia_semana = diaSemana
      if (horaInicio !== toInputTime(horario.hora_inicio)) payload.hora_inicio = horaInicio
      if (horaFin !== toInputTime(horario.hora_fin)) payload.hora_fin = horaFin

      if (Object.keys(payload).length === 0) {
        onClose()
        return
      }

      const res = await api.patch(`/api/v1/horarios/${horario.horario_id}`, payload, {
        skipAuthRedirect: true,
      })
      const updated = res.data?.horario || res.data || {}
      onSuccess({
        ...horario,
        ...payload,
        ...updated,
        horario_id: horario.horario_id,
      })
    } catch (err) {
      setError(extractApiError(err, 'No se pudo modificar el horario.'))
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
              Modificar Horario #{horario.horario_id}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Actualiza grupo, salón, día o rango horario de esta sesión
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
              <label htmlFor="edit-horario-grupo" className="text-xs font-medium text-zinc-700">
                Grupo
              </label>
              <select
                id="edit-horario-grupo"
                value={grupoId}
                onChange={(e) => {
                  setGrupoId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {grupos.map((g) => (
                  <option key={g.grupo_id} value={g.grupo_id}>
                    #{g.grupo_id} · {g.clave_grupo}
                    {g.periodo ? ` (Periodo ${g.periodo.nombre} · ${g.periodo.estatus})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-horario-salon" className="text-xs font-medium text-zinc-700">
                Salón
              </label>
              <select
                id="edit-horario-salon"
                value={salonId}
                onChange={(e) => {
                  setSalonId(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {salones.map((s) => (
                  <option key={s.salon_id} value={s.salon_id}>
                    #{s.salon_id} · {s.nombre} — Campus {s.campus_nombre || `#${s.campus_id}`} (
                    {s.estatus})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-horario-dia" className="text-xs font-medium text-zinc-700">
                  Día
                </label>
                <select
                  id="edit-horario-dia"
                  value={diaSemana}
                  onChange={(e) => {
                    setDiaSemana(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {DIAS_SEMANA.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-horario-inicio" className="text-xs font-medium text-zinc-700">
                  Hora inicio
                </label>
                <input
                  id="edit-horario-inicio"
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
                <label htmlFor="edit-horario-fin" className="text-xs font-medium text-zinc-700">
                  Hora término
                </label>
                <input
                  id="edit-horario-fin"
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
              Guardar Cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default Horarios