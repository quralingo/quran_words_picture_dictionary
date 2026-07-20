import { useEffect, useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api from '../api/client'

type StatusFilter = 'all' | 'unprocessed' | 'pending_image' | 'draft' | 'approved' | 'rejected'

interface WordItem {
  word_id: number
  arabic_text: string
  english_meaning: string
  count: number
  status: string | null
}

interface ListResponse {
  items: WordItem[]
  total: number
  page: number
  pages: number
}

const STATUS_COLORS: Record<string, string> = {
  pending_image: 'bg-blue-100 text-blue-700',
  draft: 'bg-amber-100 text-amber-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
}

const STATUS_LABELS: Record<string, string> = {
  pending_image: 'Pending Image',
  draft: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
}

const TABS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All Words' },
  { key: 'unprocessed', label: 'Unprocessed' },
  { key: 'pending_image', label: 'Pending Image' },
  { key: 'draft', label: 'Pending Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
]

export default function WordSelectorPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStatus = (searchParams.get('status') as StatusFilter) ?? 'unprocessed'

  const [status, setStatus] = useState<StatusFilter>(initialStatus)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ListResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchWords = useCallback(() => {
    setLoading(true)
    const params: Record<string, unknown> = { page, page_size: 50 }
    if (status !== 'all') params.status = status
    if (search.trim()) params.search = search.trim()
    api
      .get('/words/', { params })
      .then(res => setData(res.data))
      .finally(() => setLoading(false))
  }, [status, page, search])

  useEffect(() => {
    fetchWords()
  }, [fetchWords])

  const changeStatus = (s: StatusFilter) => {
    setStatus(s)
    setPage(1)
    setSearchParams(s !== 'all' ? { status: s } : {})
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    fetchWords()
  }

  return (
    <div className="p-8 max-w-4xl">
      <h2 className="text-xl font-semibold text-gray-900 mb-2">Word Library</h2>
      <p className="text-sm text-gray-500 mb-6">
        Select a word to generate its illustration. Words are sourced from the Quran vocabulary list.
      </p>

      {/* Status tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 mb-4 flex-wrap">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => changeStatus(t.key)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              status === t.key
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <form onSubmit={handleSearch} className="flex gap-2 mb-6">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search in English or Arabic…"
          className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg"
        >
          Search
        </button>
      </form>

      {loading ? (
        <p className="text-gray-500 text-sm">Loading…</p>
      ) : !data || data.items.length === 0 ? (
        <p className="text-gray-500 text-sm">No words found for this filter.</p>
      ) : (
        <>
          <p className="text-xs text-gray-400 mb-3">{data.total} words</p>
          <div className="space-y-2 mb-6">
            {data.items.map(word => (
              <button
                key={word.word_id}
                onClick={() => navigate(`/words/${word.word_id}`)}
                className="w-full bg-white rounded-xl border border-gray-200 p-4 flex items-center justify-between hover:border-indigo-300 hover:shadow-sm transition-all text-left"
              >
                <div className="flex items-center gap-4">
                  <span className="text-xs text-gray-400 w-10 text-right font-mono">
                    #{word.word_id}
                  </span>
                  <div>
                    <p className="text-lg font-bold text-right" dir="rtl">
                      {word.arabic_text}
                    </p>
                    <p className="text-sm text-gray-500">
                      {word.english_meaning}
                      <span className="text-xs text-gray-400 ml-2">
                        · {word.count}×
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {word.status ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        STATUS_COLORS[word.status] ?? 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {STATUS_LABELS[word.status] ?? word.status}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-400">
                      Not started
                    </span>
                  )}
                  <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </button>
            ))}
          </div>

          {data.pages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Page {data.page} of {data.pages}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 text-sm bg-white border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage(p => Math.min(data.pages, p + 1))}
                  disabled={page === data.pages}
                  className="px-3 py-1.5 text-sm bg-white border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
