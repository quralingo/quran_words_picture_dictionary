import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/client'

interface Entry {
  arabic_word: string
  description: string
}

const LABELS = [
  { title: 'Image 1 — Correct Answer', subtitle: 'top-left', color: 'border-green-300 bg-green-50' },
  { title: 'Image 2 — Distractor', subtitle: 'top-right', color: 'border-gray-200 bg-white' },
  { title: 'Image 3 — Distractor', subtitle: 'bottom-left', color: 'border-gray-200 bg-white' },
  { title: 'Image 4 — Distractor', subtitle: 'bottom-right', color: 'border-gray-200 bg-white' },
]

const emptyEntry = (): Entry => ({ arabic_word: '', description: '' })

export default function GeneratePage() {
  const navigate = useNavigate()
  const [entries, setEntries] = useState<Entry[]>([
    emptyEntry(), emptyEntry(), emptyEntry(), emptyEntry(),
  ])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const updateEntry = (index: number, field: keyof Entry, value: string) => {
    setEntries(prev => prev.map((e, i) => i === index ? { ...e, [field]: value } : e))
  }

  const isValid = entries.every(e => e.arabic_word.trim() && e.description.trim())

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/images/generate', {
        entries: entries.map(e => ({
          arabic_word: e.arabic_word.trim(),
          description: e.description.trim(),
        })),
      })
      navigate('/images?status=draft')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg || 'Image generation failed. Check AWS credentials and model access.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-3xl">
      <h2 className="text-xl font-semibold text-gray-900 mb-2">Generate Images</h2>
      <p className="text-sm text-gray-500 mb-6">
        Enter one Arabic word and illustration description per panel. Nova Canvas will generate a
        single 2×2 grid image; on approval it is cut into four 256×256 files and uploaded to S3
        (named by the correct answer word in Image 1).
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        {entries.map((entry, i) => {
          const label = LABELS[i]
          return (
            <div key={i} className={`rounded-xl border-2 p-5 ${label.color}`}>
              <div className="flex items-center gap-2 mb-4">
                <span className="text-sm font-semibold text-gray-700">{label.title}</span>
                <span className="text-xs text-gray-400">({label.subtitle})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Arabic Word <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={entry.arabic_word}
                    onChange={e => updateEntry(i, 'arabic_word', e.target.value)}
                    required
                    dir="rtl"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-lg text-right focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="الأرض"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Illustration Description <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={entry.description}
                    onChange={e => updateEntry(i, 'description', e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="A round planet with continents and oceans"
                  />
                </div>
              </div>
            </div>
          )
        })}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !isValid}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
              Generating with Nova Canvas… (this may take 15–30 seconds)
            </span>
          ) : (
            'Generate Images'
          )}
        </button>
      </form>
    </div>
  )
}
