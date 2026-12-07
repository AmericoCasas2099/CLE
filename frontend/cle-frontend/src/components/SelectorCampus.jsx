import { useState, useEffect } from 'react'
import { Building2, Loader2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

export function SelectorCampus({
  value,
  onChange,
  campuses: externalCampuses = null,
  variant = 'select', // 'select' | 'pills'
  includeAll = false,
  allLabel = 'Todos',
  totalAllCount = null,
  countsByCampus = {},
  onlyActive = false,
  label = 'Campus',
  required = false,
  disabled = false,
  error = '',
  id = 'selector-campus',
  className = '',
}) {
  const [internalCampuses, setInternalCampuses] = useState([])
  const [loading, setLoading] = useState(!Array.isArray(externalCampuses))
  const [fetchError, setFetchError] = useState('')

  useEffect(() => {
    if (Array.isArray(externalCampuses)) {
      setLoading(false)
      setFetchError('')
      return
    }

    let active = true
    const cargarCampus = async () => {
      setLoading(true)
      setFetchError('')
      try {
        const res = await api.get('/api/v1/campus', {
          params: { pagina: 1, limite: 50 },
          skipAuthRedirect: true,
        })
        if (!active) return
        const lista = Array.isArray(res.data?.campus) ? res.data.campus : []
        setInternalCampuses(lista)
      } catch (err) {
        if (!active) return
        const msg =
          err.response?.data?.mensaje ||
          err.response?.data?.detail ||
          'No se pudieron cargar los campus.'
        setFetchError(typeof msg === 'string' ? msg : 'No se pudieron cargar los campus.')
      } finally {
        if (active) setLoading(false)
      }
    }

    cargarCampus()
    return () => {
      active = false
    }
  }, [externalCampuses])

  const baseList = Array.isArray(externalCampuses) ? externalCampuses : internalCampuses
  const opciones = onlyActive
    ? baseList.filter((c) => c.estatus === 'Activo')
    : baseList

  if (variant === 'pills') {
    return (
      <div className={cn('inline-flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-1', className)}>
        {includeAll && (
          <button
            type="button"
            disabled={disabled || loading}
            onClick={() => onChange('Todos')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors',
              String(value) === 'Todos'
                ? 'bg-white text-zinc-900 shadow-2xs'
                : 'text-zinc-600 hover:text-zinc-900'
            )}
          >
            <span>{allLabel}</span>
            {totalAllCount !== null && (
              <span className="text-[11px] text-zinc-400">{totalAllCount}</span>
            )}
          </button>
        )}

        {opciones.map((c) => {
          const isSelected = String(value) === String(c.campus_id)
          const count = countsByCampus[c.campus_id]
          return (
            <button
              key={c.campus_id}
              type="button"
              disabled={disabled || loading}
              onClick={() => onChange(String(c.campus_id))}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors',
                isSelected
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              )}
            >
              <span>Campus {c.nombre}</span>
              {typeof count === 'number' && (
                <span className="text-[11px] text-zinc-400">{count}</span>
              )}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-zinc-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}

      <div className="relative">
        <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <select
          id={id}
          value={value}
          disabled={disabled || loading || opciones.length === 0}
          onChange={(e) => {
            const raw = e.target.value
            onChange(raw === 'Todos' || raw === '' ? raw : Number(raw))
          }}
          className={cn(
            'flex h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-zinc-50 disabled:text-zinc-400',
            (error || fetchError) && 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
          )}
        >
          {loading ? (
            <option value="">Cargando campus…</option>
          ) : opciones.length === 0 ? (
            <option value="">Sin campus disponibles</option>
          ) : (
            <>
              {includeAll && <option value="Todos">{allLabel}</option>}
              {opciones.map((c) => (
                <option key={c.campus_id} value={c.campus_id}>
                  #{c.campus_id} · Campus {c.nombre} ({c.estatus})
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
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  )
}

export default SelectorCampus