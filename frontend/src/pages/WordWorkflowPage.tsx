import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../api/client'

interface ImageVersion {
  version: number
  s3_key: string
  correction_prompt: string | null
  created_at: string
}

interface WordManifest {
  word_id: number
  arabic_text: string
  english_meaning: string
  illustration_description: string | null
  full_prompt: string | null
  status: string
  review_notes: string | null
  image_s3_key: string | null
  image_versions: ImageVersion[]
  created_at: string
  updated_at: string
}

interface WordDetail {
  word_id: number
  arabic_text: string
  english_meaning: string
  count: number
  manifest: WordManifest | null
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

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4 inline-block" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
    </svg>
  )
}

export default function WordWorkflowPage() {
  const { wordId } = useParams<{ wordId: string }>()
  const navigate = useNavigate()

  const [word, setWord] = useState<WordDetail | null>(null)
  const [description, setDescription] = useState('')
  const [pageLoading, setPageLoading] = useState(true)
  const [descLoading, setDescLoading] = useState(false)
  const [imageLoading, setImageLoading] = useState(false)
  const [error, setError] = useState('')
  const [imageVersion, setImageVersion] = useState(0)
  const [showPrompt, setShowPrompt] = useState(false)
  const [rejectNotes, setRejectNotes] = useState('')
  const [showRejectForm, setShowRejectForm] = useState(false)
  const [correctionPrompt, setCorrectionPrompt] = useState('')
  const [correctLoading, setCorrectLoading] = useState(false)

  useEffect(() => {
    let cancelled = false

    const init = async () => {
      setPageLoading(true)
      setError('')

      let wordData: WordDetail | null = null
      try {
        const res = await api.get(`/words/${wordId}`)
        wordData = res.data
        if (cancelled) return
        setWord(wordData)
        setDescription(wordData?.manifest?.illustration_description ?? '')
      } catch {
        if (!cancelled) setError('Failed to load word')
        return
      } finally {
        if (!cancelled) setPageLoading(false)
      }

      // Auto-start description generation for words with no manifest yet
      if (wordData && !wordData.manifest) {
        if (!cancelled) setDescLoading(true)
        try {
          const res = await api.post(`/words/${wordId}/generate-description`)
          const manifest: WordManifest = res.data
          if (cancelled) return
          setWord(prev => (prev ? { ...prev, manifest } : null))
          setDescription(manifest.illustration_description ?? '')
        } catch (e: unknown) {
          const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
          if (!cancelled) setError(msg ?? 'Failed to generate description')
        } finally {
          if (!cancelled) setDescLoading(false)
        }
      }
    }

    init()
    return () => { cancelled = true }
  }, [wordId])

  const handleGenerateDescription = async () => {
    setDescLoading(true)
    setError('')
    try {
      const res = await api.post(`/words/${wordId}/generate-description`)
      const manifest: WordManifest = res.data
      setWord(prev => (prev ? { ...prev, manifest } : null))
      setDescription(manifest.illustration_description ?? '')
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to generate description')
    } finally {
      setDescLoading(false)
    }
  }

  const handleSaveDescription = async () => {
    if (!description.trim()) return
    setDescLoading(true)
    setError('')
    try {
      const res = await api.put(`/words/${wordId}/description`, {
        description: description.trim(),
      })
      setWord(prev => (prev ? { ...prev, manifest: res.data } : null))
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to save description')
    } finally {
      setDescLoading(false)
    }
  }

  const handleGenerateImage = async () => {
    setImageLoading(true)
    setError('')
    try {
      const res = await api.post(`/words/${wordId}/generate-image`)
      setWord(prev => (prev ? { ...prev, manifest: res.data } : null))
      setImageVersion(v => v + 1)
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to generate image')
    } finally {
      setImageLoading(false)
    }
  }

  const handleRegenerate = async () => {
    setImageLoading(true)
    setError('')
    try {
      const res = await api.post(`/words/${wordId}/regenerate`)
      setWord(prev => (prev ? { ...prev, manifest: res.data } : null))
      setImageVersion(v => v + 1)
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to regenerate image')
    } finally {
      setImageLoading(false)
    }
  }

  const handleCorrectImage = async () => {
    if (!correctionPrompt.trim()) return
    setCorrectLoading(true)
    setError('')
    try {
      const res = await api.post(`/words/${wordId}/correct-image`, {
        correction_prompt: correctionPrompt.trim(),
      })
      setWord(prev => (prev ? { ...prev, manifest: res.data } : null))
      setImageVersion(v => v + 1)
      setCorrectionPrompt('')
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to apply correction')
    } finally {
      setCorrectLoading(false)
    }
  }

  const handleApprove = async () => {
    setError('')
    try {
      const res = await api.post(`/words/${wordId}/approve`)
      setWord(prev => (prev ? { ...prev, manifest: res.data } : null))
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to approve')
    }
  }

  const handleReject = async () => {
    setError('')
    try {
      const res = await api.post(`/words/${wordId}/reject`, {
        review_notes: rejectNotes || undefined,
      })
      setWord(prev => (prev ? { ...prev, manifest: res.data } : null))
      setShowRejectForm(false)
      setRejectNotes('')
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg ?? 'Failed to reject')
    }
  }

  if (pageLoading) {
    return <div className="p-8 text-gray-500 text-sm">Loading…</div>
  }

  if (!word) {
    return (
      <div className="p-8">
        {error ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        ) : (
          <p className="text-red-500 text-sm">Word not found.</p>
        )}
      </div>
    )
  }

  const manifest = word.manifest
  const status = manifest?.status ?? 'unprocessed'
  const isApproved = status === 'approved'
  const hasDescription = !!(manifest?.illustration_description)
  const descriptionChanged = description !== (manifest?.illustration_description ?? '')
  const showImage = !!manifest?.image_s3_key && ['draft', 'approved', 'rejected'].includes(status)

  return (
    <div className="p-8 max-w-2xl">
      {/* Back link */}
      <button
        onClick={() => navigate('/words')}
        className="text-sm text-indigo-600 hover:text-indigo-800 mb-6 flex items-center gap-1"
      >
        ← Back to Word Library
      </button>

      {/* Word header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <p className="text-3xl font-bold mb-1" dir="rtl">
            {word.arabic_text}
          </p>
          <p className="text-gray-500 text-sm">
            {word.english_meaning}
            <span className="text-gray-400 ml-2">
              · {word.count} occurrence{word.count !== 1 ? 's' : ''}
            </span>
          </p>
        </div>
        {manifest && (
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-medium flex-shrink-0 ${
              STATUS_COLORS[status] ?? 'bg-gray-100 text-gray-600'
            }`}
          >
            {STATUS_LABELS[status] ?? status}
          </span>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
          <p className="text-red-700 text-sm">{error}</p>
        </div>
      )}

      {/* Step 1 — Illustration Description */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <h3 className="font-semibold text-gray-800 mb-1">
          Step 1 — Illustration Description
        </h3>
        <p className="text-xs text-gray-400 mb-3">
          {descLoading && !manifest
            ? 'Generating description with AI…'
            : 'Generate an AI description or write your own, then save it.'}
        </p>

        {descLoading && !manifest ? (
          <div className="flex items-center gap-2 text-indigo-600 text-sm py-2">
            <Spinner />
            <span>Generating illustration description…</span>
          </div>
        ) : (
          <>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              disabled={isApproved || descLoading}
              rows={3}
              placeholder="Description will appear here after generation…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-50 disabled:text-gray-500 mb-3 resize-none"
            />

            {!isApproved && (
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={handleGenerateDescription}
                  disabled={descLoading || imageLoading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg disabled:opacity-50 flex items-center gap-2"
                >
                  {descLoading ? (
                    <>
                      <Spinner /> Generating…
                    </>
                  ) : (
                    'Regenerate with AI'
                  )}
                </button>

                {descriptionChanged && description.trim() && (
                  <button
                    onClick={handleSaveDescription}
                    disabled={descLoading || imageLoading}
                    className="px-4 py-2 bg-gray-700 hover:bg-gray-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
                  >
                    Save Description
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Step 2 — Illustration (shown once description exists) */}
      {hasDescription && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-1">Step 2 — Illustration</h3>
          <p className="text-xs text-gray-400 mb-4">
            Generate the illustration using Nova Canvas, then approve or reject it.
          </p>

          {/* Generate / Regenerate button */}
          {!isApproved && status === 'pending_image' && (
            <button
              onClick={handleGenerateImage}
              disabled={imageLoading || descLoading}
              className="mb-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-lg disabled:opacity-50 flex items-center gap-2"
            >
              {imageLoading ? (
                <>
                  <Spinner /> Generating illustration… (15–30 s)
                </>
              ) : (
                'Generate Illustration'
              )}
            </button>
          )}

          {/* Image display */}
          {showImage && (
            <div className="space-y-4">
              <img
                key={imageVersion}
                src={`/api/v1/words/${wordId}/image?v=${imageVersion}`}
                alt={`Illustration for ${word.arabic_text}`}
                className="rounded-lg border border-gray-200"
                style={{ width: '256px', height: '256px', imageRendering: 'pixelated' }}
              />

              {/* Full prompt toggle */}
              {manifest?.full_prompt && (
                <div>
                  <button
                    onClick={() => setShowPrompt(p => !p)}
                    className="text-xs text-indigo-600 hover:text-indigo-800"
                  >
                    {showPrompt ? 'Hide full prompt' : 'Show full prompt'}
                  </button>
                  {showPrompt && (
                    <pre className="mt-2 text-xs bg-gray-50 rounded p-3 overflow-auto whitespace-pre-wrap text-gray-600 max-h-40">
                      {manifest.full_prompt}
                    </pre>
                  )}
                </div>
              )}

              {/* Review notes */}
              {manifest?.review_notes && (
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs font-medium text-gray-400">Review Notes</p>
                  <p className="text-sm text-gray-700 mt-0.5">{manifest.review_notes}</p>
                </div>
              )}

              {/* Targeted correction */}
              {(status === 'draft' || status === 'rejected') && (
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <p className="text-xs font-medium text-gray-500 mb-2">
                    Describe only what needs to change
                  </p>
                  <textarea
                    value={correctionPrompt}
                    onChange={e => setCorrectionPrompt(e.target.value)}
                    disabled={correctLoading}
                    rows={2}
                    placeholder="e.g. Make the hat blue instead of purple…"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-100 mb-2 resize-none"
                  />
                  <button
                    onClick={handleCorrectImage}
                    disabled={correctLoading || !correctionPrompt.trim()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg disabled:opacity-50 flex items-center gap-2"
                  >
                    {correctLoading ? <><Spinner /> Applying correction…</> : 'Apply Correction'}
                  </button>
                </div>
              )}

              {/* Version history — latest first */}
              {manifest?.image_versions && manifest.image_versions.length > 1 && (
                <div>
                  <p className="text-xs font-medium text-gray-400 mb-2">
                    Version history ({manifest.image_versions.length})
                  </p>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {[...manifest.image_versions].reverse().map(v => (
                      <div key={v.version} className="flex-shrink-0 text-center">
                        <img
                          src={`/api/v1/words/${wordId}/image?version=${v.version}`}
                          alt={`Version ${v.version}`}
                          className="rounded border border-gray-200"
                          style={{ width: '96px', height: '96px', imageRendering: 'pixelated' }}
                        />
                        <p className="text-xs text-gray-400 mt-1">v{v.version}</p>
                        {v.correction_prompt && (
                          <p className="text-xs text-gray-500 max-w-[96px] truncate" title={v.correction_prompt}>
                            {v.correction_prompt}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action buttons */}
              {status === 'draft' && (
                <div className="space-y-3">
                  <div className="flex gap-2 flex-wrap">
                    <button
                      onClick={handleApprove}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => setShowRejectForm(f => !f)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg"
                    >
                      Reject
                    </button>
                    <button
                      onClick={handleRegenerate}
                      disabled={imageLoading}
                      className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white text-sm font-medium rounded-lg disabled:opacity-50 flex items-center gap-2"
                    >
                      {imageLoading ? <><Spinner /> Regenerating…</> : 'Regenerate'}
                    </button>
                  </div>

                  {showRejectForm && (
                    <div className="border border-red-200 rounded-lg p-4 bg-red-50">
                      <textarea
                        value={rejectNotes}
                        onChange={e => setRejectNotes(e.target.value)}
                        placeholder="Reason for rejection (optional)…"
                        rows={2}
                        className="w-full border border-red-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 bg-white mb-2 resize-none"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={handleReject}
                          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg"
                        >
                          Confirm Reject
                        </button>
                        <button
                          onClick={() => { setShowRejectForm(false); setRejectNotes('') }}
                          className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-lg"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {status === 'rejected' && (
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={handleRegenerate}
                    disabled={imageLoading}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded-lg disabled:opacity-50 flex items-center gap-2"
                  >
                    {imageLoading ? <><Spinner /> Regenerating…</> : 'Regenerate Illustration'}
                  </button>
                  <p className="text-xs text-gray-400 self-center">
                    Or edit the description above and save, then generate a new illustration.
                  </p>
                </div>
              )}

              {status === 'approved' && (
                <div className="flex items-center gap-2 text-green-700">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-sm font-medium">
                    Image approved and saved to S3
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Pending image state — no image generated yet, but description exists */}
          {!showImage && status === 'pending_image' && !imageLoading && (
            <p className="text-sm text-gray-400">
              Click "Generate Illustration" above to create the image.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
