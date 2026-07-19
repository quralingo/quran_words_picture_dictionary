import { useEffect, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'

type StatusFilter = 'all' | 'draft' | 'approved' | 'rejected'

interface WordEntry { arabic_word: string; description: string }

interface ImageRecord {
  id: string
  arabic_word: string
  entries: WordEntry[]
  full_prompt: string
  status: string
  review_notes: string | null
  s3_keys: string[] | null
  created_at: string
}

interface ListResponse { items: ImageRecord[]; total: number; page: number; pages: number }

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-amber-100 text-amber-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
}

const PANEL_LABELS = [
  { label: '1 — Correct', pos: 'top-left', color: 'bg-green-50 border-green-200' },
  { label: '2 — Distractor', pos: 'top-right', color: 'bg-gray-50 border-gray-200' },
  { label: '3 — Distractor', pos: 'bottom-left', color: 'bg-gray-50 border-gray-200' },
  { label: '4 — Distractor', pos: 'bottom-right', color: 'bg-gray-50 border-gray-200' },
]

function ReviewModal({
  image,
  action,
  onClose,
  onDone,
}: {
  image: ImageRecord
  action: 'approve' | 'reject'
  onClose: () => void
  onDone: () => void
}) {
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    setLoading(true); setError('')
    try {
      await api.post(`/images/${image.id}/${action}`, { review_notes: notes || undefined })
      onDone()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg || `Failed to ${action} image`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h3 className="font-semibold text-gray-900 mb-1 capitalize">{action} Image</h3>
        <p className="text-lg text-right font-bold text-gray-800 mb-4" dir="rtl">
          {image.arabic_word}
        </p>
        {action === 'approve' && (
          <p className="text-xs text-gray-500 mb-3">
            Approving will cut the combined image into 4 pieces and upload them to S3.
          </p>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes {action === 'reject' ? '(recommended)' : '(optional)'}
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={3}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder={action === 'reject' ? 'Reason for rejection…' : 'Optional notes…'}
          />
        </div>
        {error && <p className="text-red-600 text-sm mt-2">{error}</p>}
        <div className="flex gap-3 mt-4">
          <button
            onClick={onClose}
            className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium py-2 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={loading}
            className={`flex-1 text-white text-sm font-medium py-2 rounded-lg disabled:opacity-50 ${
              action === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {loading
              ? action === 'approve' ? 'Uploading to S3…' : 'Saving…'
              : action === 'approve' ? 'Approve & Upload' : 'Reject'}
          </button>
        </div>
      </div>
    </div>
  )
}

function ImageCard({ image, onReview }: { image: ImageRecord; onReview: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject' | null>(null)
  const [showPrompt, setShowPrompt] = useState(false)

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                STATUS_COLORS[image.status] || 'bg-gray-100 text-gray-600'
              }`}
            >
              {image.status}
            </span>
            <span className="text-xs text-gray-400">{new Date(image.created_at).toLocaleString()}</span>
          </div>
          {/* 2×2 word summary */}
          <div className="grid grid-cols-2 gap-2 mt-2">
            {image.entries.map((entry, i) => (
              <div
                key={i}
                className={`rounded-lg border px-3 py-2 ${PANEL_LABELS[i].color}`}
              >
                <p className="text-xs text-gray-400 mb-0.5">{PANEL_LABELS[i].label}</p>
                <p className="text-base font-bold text-right" dir="rtl">{entry.arabic_word}</p>
                <p className="text-xs text-gray-500 mt-0.5 truncate">{entry.description}</p>
              </div>
            ))}
          </div>
        </div>
        <button
          onClick={() => setExpanded(e => !e)}
          className="flex-shrink-0 text-xs text-gray-400 hover:text-gray-600 whitespace-nowrap mt-1"
        >
          {expanded ? '▲ Less' : '▼ More'}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
          <div className="flex justify-center">
            <img
              src={`/api/v1/images/${image.id}/preview`}
              alt={`Generated illustrations for ${image.arabic_word}`}
              className="rounded-lg border border-gray-200 max-w-full"
              style={{ imageRendering: 'pixelated', width: '512px', height: '512px' }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {image.entries.map((entry, i) => (
              <div key={i} className={`rounded-lg border p-2 text-xs ${PANEL_LABELS[i].color}`}>
                <p className="font-medium text-gray-500 mb-0.5">{PANEL_LABELS[i].label} ({PANEL_LABELS[i].pos})</p>
                <p className="text-base font-bold text-right" dir="rtl">{entry.arabic_word}</p>
                <p className="text-gray-600 mt-0.5">{entry.description}</p>
              </div>
            ))}
          </div>

          <div>
            <button
              onClick={() => setShowPrompt(p => !p)}
              className="text-xs text-indigo-600 hover:text-indigo-800"
            >
              {showPrompt ? 'Hide full prompt' : 'Show full prompt'}
            </button>
            {showPrompt && (
              <pre className="mt-2 text-xs bg-gray-50 rounded p-3 overflow-auto whitespace-pre-wrap text-gray-600 max-h-48">
                {image.full_prompt}
              </pre>
            )}
          </div>

          {image.review_notes && (
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs font-medium text-gray-400">Review Notes</p>
              <p className="text-sm text-gray-700 mt-0.5">{image.review_notes}</p>
            </div>
          )}

          {image.s3_keys && (
            <div className="bg-green-50 rounded-lg p-3">
              <p className="text-xs font-medium text-green-600 mb-1">Uploaded to S3</p>
              {image.s3_keys.map(key => (
                <p key={key} className="text-xs text-green-800 font-mono">{key}</p>
              ))}
            </div>
          )}

          {image.status === 'draft' && (
            <div className="flex gap-2">
              <button
                onClick={() => setReviewAction('approve')}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white text-sm font-medium py-2 rounded-lg"
              >
                Approve & Upload to S3
              </button>
              <button
                onClick={() => setReviewAction('reject')}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-medium py-2 rounded-lg"
              >
                Reject
              </button>
            </div>
          )}
        </div>
      )}

      {reviewAction && (
        <ReviewModal
          image={image}
          action={reviewAction}
          onClose={() => setReviewAction(null)}
          onDone={() => { setReviewAction(null); onReview() }}
        />
      )}
    </div>
  )
}

export default function ImagesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStatus = (searchParams.get('status') as StatusFilter) || 'all'
  const [status, setStatus] = useState<StatusFilter>(initialStatus)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ListResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchImages = useCallback(() => {
    setLoading(true)
    const params: Record<string, unknown> = { page, page_size: 10 }
    if (status !== 'all') params.status = status
    api.get('/images/', { params }).then(res => setData(res.data)).finally(() => setLoading(false))
  }, [status, page])

  useEffect(() => { fetchImages() }, [fetchImages])

  const changeStatus = (s: StatusFilter) => {
    setStatus(s)
    setPage(1)
    setSearchParams(s !== 'all' ? { status: s } : {})
  }

  const tabs: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'draft', label: 'Pending Review' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
  ]

  return (
    <div className="p-8 max-w-4xl">
      <h2 className="text-xl font-semibold text-gray-900 mb-6">Review Images</h2>
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 mb-6 w-fit">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => changeStatus(t.key)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              status === t.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-500 text-sm">Loading…</p>
      ) : !data || data.items.length === 0 ? (
        <p className="text-gray-500 text-sm">No images found.</p>
      ) : (
        <>
          <div className="space-y-4 mb-6">
            {data.items.map(img => (
              <ImageCard key={img.id} image={img} onReview={fetchImages} />
            ))}
          </div>
          {data.pages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                {data.total} images · Page {data.page} of {data.pages}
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
