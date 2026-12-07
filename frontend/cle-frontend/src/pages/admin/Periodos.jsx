import { useState, useEffect } from 'react'
import {
  CalendarRange,
  CalendarPlus,
  CalendarCheck2,
  CalendarClock,
  Pencil,
  Lock,
  Unlock,
  Eye,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

function toInputDate(isoString) {
  if (!isoString) return ''
  return String(isoString).slice(0, 10)
}

function formatFechaCorta(isoString) {
  const ymd = toInputDate(isoString)
  if (!ymd) return '—'
  const date = new Date(`${ymd}T12:00:00`)
  if (Number.isNaN(date.getTime())) return ymd
  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatFechaHora(isoString) {
  if (!isoString) return 'Sin cierre registrado'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function calcularDuracion(inicioIso, finIso) {
  const ini = toInputDate(inicioIso)
  const fin = toInputDate(finIso)
  if (!ini || !fin) return null
  const d1 = new Date(`${ini}T12:00:00`)
  const d2 = new Date(`${fin}T12:00:00`)
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d2 < d1) return null
  const dias = Math.round((d2 - d1) / (1000 * 60 * 60 * 24)) + 1
  const semanas = Math.round(dias / 7)
  return semanas >= 1 ? `${dias} días (~${semanas} sem.)` : `${dias} días`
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

export function Periodos() {
  const [periodos, setPeriodos] = useState([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [limite] = useState(20)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [estatusFilter, setEstatusFilter] = useState('Todos')
  const [bannerMessage, setBannerMessage] = useState('')

  // Modales CRUD (Consultar detalle, Crear CLE-215, Editar CLE-230, Inhabilitar/Reabrir CLE-241)
  const [detailPeriodo, setDetailPeriodo] = useState(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingPeriodo, setEditingPeriodo] = useState(null)
  const [statusTargetPeriodo, setStatusTargetPeriodo] = useState(null)

  const consultarPeriodos = async (targetPage = pagina) => {
    setLoading(true)
    setLoadError('')
    try {
      const params = { pagina: targetPage, limite }
      if (estatusFilter !== 'Todos') {
        params.estatus = estatusFilter
      }

      const res = await api.get('/api/v1/periodos', {
        params,
        skipAuthRedirect: true,
      })
      const data = res.data || {}
      const lista = Array.isArray(data.periodos) ? data.periodos : []

      setPeriodos(lista)
      setTotal(Number(data.total ?? lista.length))
      setPagina(Number(data.pagina ?? targetPage))
    } catch (err) {
      setLoadError(
        extractApiError(err, 'No se pudo obtener el catálogo de periodos escolares.')
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    consultarPeriodos(1)
  }, [estatusFilter])

  const filtrados = periodos.filter((p) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    const nombre = (p.nombre || '').toLowerCase()
    const idStr = String(p.periodo_id || '')
    return nombre.includes(q) || idStr.includes(q)
  })

  const activosEnPagina = periodos.filter((p) => p.estatus === 'Activo')
  const cerradosEnPagina = periodos.filter((p) => p.estatus !== 'Activo')
  const periodoVigente = activosEnPagina[0] || null
  const totalPages = Math.max(1, Math.ceil(total / limite))

  const handleCreated = (nuevoPeriodo) => {
    setIsCreateOpen(false)
    setBannerMessage(
      `Periodo #${nuevoPeriodo.periodo_id} (${nuevoPeriodo.nombre}) registrado y disponible para grupos.`
    )
    consultarPeriodos(1)
  }

  const handleUpdated = (periodoActualizado) => {
    setPeriodos((prev) =>
      prev.map((p) =>
        p.periodo_id === periodoActualizado.periodo_id ? periodoActualizado : p
      )
    )
    setEditingPeriodo(null)
    setBannerMessage(
      `Periodo #${periodoActualizado.periodo_id} (${periodoActualizado.nombre}) actualizado correctamente.`
    )
    consultarPeriodos(pagina)
  }

  const handleStatusChanged = (periodoActualizado, resumenBackend = '') => {
    setStatusTargetPeriodo(null)
    setBannerMessage(
      resumenBackend ||
        `El periodo ${periodoActualizado.nombre} cambió a estatus ${periodoActualizado.estatus}.`
    )
    consultarPeriodos(pagina)
  }

  return (
    <div className="space-y-6 p-8">
      {/* Encabezado principal */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Periodos Escolares
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Gestiona los ciclos académicos, vigencias y cierres operativos para la oferta de grupos.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => consultarPeriodos(pagina)}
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
            Nuevo Periodo
          </button>
        </div>
      </div>

      {/* Tarjetas KPI de resumen */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
            <CalendarCheck2 className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-zinc-500">Ciclo activo destacado</p>
            {periodoVigente ? (
              <>
                <p className="mt-1 truncate text-base font-semibold text-zinc-900">
                  {periodoVigente.nombre}{' '}
                  <span className="font-mono text-xs font-normal text-zinc-400">
                    #{periodoVigente.periodo_id}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {formatFechaCorta(periodoVigente.fecha_inicio)} –{' '}
                  {formatFechaCorta(periodoVigente.fecha_fin)}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm font-medium text-zinc-400">Sin periodo activo en vista</p>
            )}
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
            <CalendarRange className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Periodos activos</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">
              {activosEnPagina.length}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">Disponibles para grupos e inscripciones</p>
          </div>
        </div>

        <div className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-sm">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 ring-1 ring-zinc-200">
            <CalendarClock className="size-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-500">Total registrados</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-zinc-900">{total}</p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {cerradosEnPagina.length} cerrado(s) en esta página
            </p>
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

      {/* TABLA PRINCIPAL DEL CRUD */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              placeholder="Buscar periodo por nombre o ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex h-9 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1">
            {[
              { value: 'Todos', label: 'Todos' },
              { value: 'Activo', label: 'Activos' },
              { value: 'Inactivo', label: 'Inactivos / Cerrados' },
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
            Consultando periodos escolares…
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="size-5" />
            </div>
            <p className="max-w-md text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => consultarPeriodos(pagina)}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Reintentar consulta
            </button>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <CalendarRange className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              Sin periodos registrados
            </h3>
            <p className="mt-1 max-w-sm text-xs text-zinc-500">
              No hay ciclos escolares que coincidan con el filtro aplicado.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs text-zinc-500">
                    <th className="px-5 py-2.5 font-medium">ID</th>
                    <th className="px-5 py-2.5 font-medium">Periodo</th>
                    <th className="px-5 py-2.5 font-medium">Vigencia</th>
                    <th className="px-5 py-2.5 font-medium">Duración</th>
                    <th className="px-5 py-2.5 font-medium">Estatus</th>
                    <th className="px-5 py-2.5 font-medium">Cierre</th>
                    <th className="px-5 py-2.5 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filtrados.map((p) => {
                    const isActivo = p.estatus === 'Activo'
                    const duracion = calcularDuracion(p.fecha_inicio, p.fecha_fin)

                    return (
                      <tr
                        key={p.periodo_id}
                        className={cn(
                          'transition-colors hover:bg-zinc-50/70',
                          !isActivo && 'bg-zinc-50/40'
                        )}
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium text-zinc-500">
                          #{p.periodo_id}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className="font-semibold text-zinc-900">{p.nombre}</span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-xs tabular-nums text-zinc-700">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{formatFechaCorta(p.fecha_inicio)}</span>
                            <ArrowRight className="size-3 text-zinc-400" />
                            <span>{formatFechaCorta(p.fecha_fin)}</span>
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-500">
                          {duracion ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">
                              <Clock className="size-3 text-zinc-400" />
                              {duracion}
                            </span>
                          ) : (
                            '—'
                          )}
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
                            {p.estatus}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-500">
                          {p.fecha_cierre ? formatFechaCorta(p.fecha_cierre) : '—'}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailPeriodo(p)}
                              title="Consultar detalle"
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600"
                            >
                              <Eye className="size-3.5" />
                              Detalle
                            </button>

                            <button
                              type="button"
                              disabled={!isActivo}
                              onClick={() => {
                                setBannerMessage('')
                                setEditingPeriodo(p)
                              }}
                              title={
                                isActivo
                                  ? 'Modificar periodo'
                                  : 'Los periodos cerrados no se pueden editar'
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-indigo-600 disabled:pointer-events-none disabled:opacity-40"
                            >
                              <Pencil className="size-3.5" />
                              Editar
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setBannerMessage('')
                                setStatusTargetPeriodo(p)
                              }}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                                isActivo
                                  ? 'border-zinc-200 bg-white text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700'
                                  : 'border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100'
                              )}
                            >
                              {isActivo ? (
                                <>
                                  <Lock className="size-3.5" />
                                  Inhabilitar
                                </>
                              ) : (
                                <>
                                  <Unlock className="size-3.5" />
                                  Reabrir
                                </>
                              )}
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
                  onClick={() => consultarPeriodos(pagina - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" />
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={pagina >= totalPages || loading}
                  onClick={() => consultarPeriodos(pagina + 1)}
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

      {/* MODAL 1: CONSULTAR DETALLE (GET /api/v1/periodos/:id) */}
      {detailPeriodo && (
        <DetallePeriodoModal
          periodo={detailPeriodo}
          onClose={() => setDetailPeriodo(null)}
        />
      )}

      {/* MODAL 2 y 3: REGISTRAR (CLE-215) / MODIFICAR (CLE-230) */}
      {(isCreateOpen || editingPeriodo) && (
        <PeriodoFormModal
          initialPeriodo={editingPeriodo}
          onClose={() => {
            setIsCreateOpen(false)
            setEditingPeriodo(null)
          }}
          onSuccess={(guardado) =>
            editingPeriodo ? handleUpdated(guardado) : handleCreated(guardado)
          }
        />
      )}

      {/* MODAL 4: INHABILITAR / CERRAR O REABRIR PERIODO (CLE-241) */}
      {statusTargetPeriodo && (
        <ConfirmarEstatusPeriodoModal
          periodo={statusTargetPeriodo}
          onClose={() => setStatusTargetPeriodo(null)}
          onSuccess={handleStatusChanged}
        />
      )}
    </div>
  )
}

function DetallePeriodoModal({ periodo, onClose }) {
  const [detalle, setDetalle] = useState(periodo)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const fetchDetalle = async () => {
      try {
        const res = await api.get(`/api/v1/periodos/${periodo.periodo_id}`, {
          skipAuthRedirect: true,
        })
        if (!active) return
        if (res.data?.periodo) setDetalle(res.data.periodo)
      } catch {
        // Conserva los datos ya cargados en fila si falla
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchDetalle()
    return () => {
      active = false
    }
  }, [periodo.periodo_id])

  const isActivo = detalle.estatus === 'Activo'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Periodo #{detalle.periodo_id} · {detalle.nombre}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">Ficha técnica del ciclo escolar</p>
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
              Sincronizando datos del periodo…
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4">
              <div>
                <dt className="text-xs text-zinc-500">Identificador</dt>
                <dd className="mt-0.5 font-mono font-semibold text-zinc-900">
                  #{detalle.periodo_id}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Estatus operativo</dt>
                <dd className="mt-0.5">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
                      isActivo
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                        : 'bg-zinc-100 text-zinc-600 ring-zinc-500/20'
                    )}
                  >
                    {detalle.estatus}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Fecha de inicio</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">
                  {formatFechaCorta(detalle.fecha_inicio)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Fecha de término</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">
                  {formatFechaCorta(detalle.fecha_fin)}
                </dd>
              </div>
              <div className="col-span-2 border-t border-zinc-200/80 pt-3">
                <dt className="text-xs text-zinc-500">Fecha de cierre académico</dt>
                <dd className="mt-0.5 text-xs font-medium text-zinc-700">
                  {formatFechaHora(detalle.fecha_cierre)}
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

function PeriodoFormModal({ initialPeriodo = null, onClose, onSuccess }) {
  const isEdit = Boolean(initialPeriodo)
  const [nombre, setNombre] = useState(initialPeriodo?.nombre || '')
  const [fechaInicio, setFechaInicio] = useState(toInputDate(initialPeriodo?.fecha_inicio))
  const [fechaFin, setFechaFin] = useState(toInputDate(initialPeriodo?.fecha_fin))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const duracionPreview = calcularDuracion(fechaInicio, fechaFin)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      if (isEdit) {
        const payload = {}
        const nombreLimpio = nombre.trim()
        if (nombreLimpio !== (initialPeriodo.nombre || '')) payload.nombre = nombreLimpio
        if (fechaInicio !== toInputDate(initialPeriodo.fecha_inicio)) {
          payload.fecha_inicio = fechaInicio
        }
        if (fechaFin !== toInputDate(initialPeriodo.fecha_fin)) {
          payload.fecha_fin = fechaFin
        }

        if (Object.keys(payload).length === 0) {
          onClose()
          return
        }

        const res = await api.patch(
          `/api/v1/periodos/${initialPeriodo.periodo_id}`,
          payload,
          { skipAuthRedirect: true }
        )
        const updated = res.data?.periodo || res.data || {}
        onSuccess({
          ...initialPeriodo,
          ...payload,
          ...updated,
          periodo_id: initialPeriodo.periodo_id,
        })
      } else {
        const payload = {
          nombre: nombre.trim(),
          fecha_inicio: fechaInicio,
          fecha_fin: fechaFin,
        }
        const res = await api.post('/api/v1/periodos', payload, {
          skipAuthRedirect: true,
        })
        const created = res.data?.periodo || res.data || {}
        onSuccess({
          periodo_id: created.periodo_id ?? Date.now(),
          nombre: created.nombre ?? payload.nombre,
          fecha_inicio: created.fecha_inicio ?? payload.fecha_inicio,
          fecha_fin: created.fecha_fin ?? payload.fecha_fin,
          estatus: created.estatus ?? 'Activo',
          fecha_cierre: created.fecha_cierre ?? null,
        })
      }
    } catch (err) {
      setError(
        extractApiError(
          err,
          isEdit ? 'No se pudo modificar el periodo.' : 'No se pudo registrar el periodo.'
        )
      )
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
              {isEdit
                ? `Modificar Periodo #${initialPeriodo.periodo_id}`
                : 'Registrar Nuevo Periodo'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Define el nombre del ciclo escolar y sus fechas de inicio y término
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
              <label htmlFor="periodo-nombre" className="text-xs font-medium text-zinc-700">
                Nombre del periodo <span className="text-rose-600">*</span>
              </label>
              <input
                id="periodo-nombre"
                autoFocus
                placeholder="Ej. Agosto-Diciembre 2027"
                value={nombre}
                onChange={(e) => {
                  setNombre(e.target.value)
                  if (error) setError('')
                }}
                className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="periodo-inicio" className="text-xs font-medium text-zinc-700">
                  Fecha de inicio <span className="text-rose-600">*</span>
                </label>
                <input
                  id="periodo-inicio"
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => {
                    setFechaInicio(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="periodo-fin" className="text-xs font-medium text-zinc-700">
                  Fecha de término <span className="text-rose-600">*</span>
                </label>
                <input
                  id="periodo-fin"
                  type="date"
                  value={fechaFin}
                  onChange={(e) => {
                    setFechaFin(e.target.value)
                    if (error) setError('')
                  }}
                  className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {duracionPreview && (
              <div className="flex items-center justify-between rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-800">
                <span>Duración estimada del ciclo</span>
                <span className="font-semibold">{duracionPreview}</span>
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
              {isEdit ? 'Guardar Cambios' : 'Registrar Periodo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ConfirmarEstatusPeriodoModal({ periodo, onClose, onSuccess }) {
  const isInhabilitar = periodo.estatus === 'Activo'
  const nextStatus = isInhabilitar ? 'Inactivo' : 'Activo'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleConfirm = async () => {
    setSubmitting(true)
    setError('')
    try {
      const res = await api.patch(
        `/api/v1/periodos/${periodo.periodo_id}/estatus`,
        { estatus: nextStatus },
        { skipAuthRedirect: true }
      )
      const msg = res.data?.mensaje || ''
      onSuccess({ ...periodo, estatus: nextStatus }, msg)
    } catch (err) {
      setError(extractApiError(err, 'No se pudo actualizar el estatus del periodo.'))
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
              isInhabilitar ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
            )}
          >
            <AlertTriangle className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-zinc-900">
              {isInhabilitar
                ? `¿Inhabilitar y cerrar periodo ${periodo.nombre}?`
                : `¿Reabrir periodo ${periodo.nombre}?`}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              {isInhabilitar ? (
                <>
                  Al pasar <strong className="text-zinc-800">{periodo.nombre}</strong> a{' '}
                  <span className="font-medium text-rose-700">Inactivo</span>, el sistema cerrará
                  el ciclo, calculará promedios finales y asignará resultados aprobatorios o
                  reprobatorios en las inscripciones pendientes.
                </>
              ) : (
                <>
                  El periodo <strong className="text-zinc-800">{periodo.nombre}</strong> volverá a
                  estar <span className="font-medium text-emerald-700">Activo</span> sin alterar
                  calificaciones individuales previas.
                </>
              )}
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
              isInhabilitar ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
            )}
          >
            {submitting && <Loader2 className="size-3.5 animate-spin" />}
            {isInhabilitar ? 'Confirmar cierre' : 'Confirmar reapertura'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default Periodos