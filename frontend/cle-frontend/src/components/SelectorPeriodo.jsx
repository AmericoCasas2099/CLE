import { useState, useEffect } from 'react'
import { CalendarRange, Loader2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

export function SelectorPeriodo({
  value,
  onChange,
  periodos: externalPeriodos = null,
  includeAll = false,
  allLabel = 'Todos los periodos',
  onlyActive = false,
  label = 'Periodo escolar',
  required = false,
  disabled = false,
  id = 'selector-periodo',
  className = '',
}) {
  const [internalPeriodos, setInternalPeriodos] = useState([])
  const [loading, setLoading] = useState(!Array.isArray(externalPeriodos))
  const [fetchError, setFetchError] = useState('')

  useEffect(() => {
    if (Array.isArray(externalPeriodos)) {
      setLoading(false)
      return
    }

    let active = true
    const cargar = async () => {
      setLoading(true)
      setFetchError('')
      try {
        const params = { pagina: 1, limite: 50 }
        if (onlyActive) params.estatus = 'Activo'

        const res = await api.get('/api/v1/periodos', {
          params,
          skipAuthRedirect: true,
        })
        if (!active) return
        setInternalPeriodos(Array.isArray(res.data?.periodos) ? res.data.periodos : [])
      } catch (err) {
        if (!active) return
        const msg = err.response?.data?.mensaje || err.response?.data?.detail
        setFetchError(typeof msg === 'string' ? msg : 'No se pudieron cargar los periodos.')
      } finally {
        if (active) setLoading(false)
      }
    }

    cargar()
    return () => {
      active = false
    }
  }, [externalPeriodos, onlyActive])

  const baseList = Array.isArray(externalPeriodos) ? externalPeriodos : internalPeriodos
  const opciones = onlyActive ? baseList.filter((p) => p.estatus === 'Activo') : baseList

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-zinc-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}

      <div className="relative">
        <CalendarRange className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <select
          id={id}
          value={value}
          disabled={disabled || loading || opciones.length === 0}
          onChange={(e) => {
            const raw = e.target.value
            onChange(raw === 'Todos' || raw === '' ? raw : Number(raw))
          }}
          className="flex h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-zinc-50 disabled:text-zinc-400"
        >
          {loading ? (
            <option value="">Cargando periodos…</option>
          ) : opciones.length === 0 ? (
            <option value="">Sin periodos disponibles</option>
          ) : (
            <>
              {includeAll && <option value="Todos">{allLabel}</option>}
              {opciones.map((p) => (
                <option key={p.periodo_id} value={p.periodo_id}>
                  #{p.periodo_id} · {p.nombre} ({p.estatus})
                </option>
              ))}
            </>
          )}
        </select>
        {loading && (
          <Loader2 className="pointer-events-none absolute right-8 top-1/2 size-4 -translate-y-1/2 animate-spin text-indigo-600" />
        )}
      </div>

      {fetchError && (
        <p className="flex items-center gap-1 text-xs text-rose-600">
          <AlertCircle className="size-3.5 shrink-0" />
          <span>{fetchError}</span>
        </p>
      )}
    </div>
  )
}

export default SelectorPeriodo