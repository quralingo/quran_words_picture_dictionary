import { useEffect, useState } from 'react'
import api from '../api/client'

interface BackupStatus {
  exists: boolean
  last_modified?: string
  size_bytes?: number
  bucket: string
  key: string
}

export default function BackupPage() {
  const [status, setStatus] = useState<BackupStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [message, setMessage] = useState('')

  const fetchStatus = () => {
    setLoading(true)
    api.get('/backup/status').then(res => setStatus(res.data)).finally(() => setLoading(false))
  }

  useEffect(() => { fetchStatus() }, [])

  const upload = async () => {
    setUploading(true); setMessage('')
    try {
      await api.post('/backup/upload')
      setMessage('Database backed up to S3 successfully.')
      fetchStatus()
    } catch {
      setMessage('Upload failed. Check S3 credentials.')
    } finally { setUploading(false) }
  }

  const restore = async () => {
    if (!confirm('Restore will overwrite the local database with the S3 backup. Continue?')) return
    setRestoring(true); setMessage('')
    try {
      await api.post('/backup/restore')
      setMessage('Database restored from S3 successfully.')
    } catch {
      setMessage('Restore failed.')
    } finally { setRestoring(false) }
  }

  return (
    <div className="p-8 max-w-lg">
      <h2 className="text-xl font-semibold text-gray-900 mb-6">Database Backup</h2>
      {loading ? (
        <p className="text-gray-500 text-sm">Loading…</p>
      ) : status ? (
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${status.exists ? 'bg-green-500' : 'bg-gray-300'}`} />
            <span className="text-sm font-medium text-gray-700">
              {status.exists ? 'Backup exists' : 'No backup found'}
            </span>
          </div>
          {status.exists && (
            <>
              <p className="text-xs text-gray-500">Last modified: {status.last_modified}</p>
              <p className="text-xs text-gray-500">
                Size: {status.size_bytes ? (status.size_bytes / 1024).toFixed(1) + ' KB' : '—'}
              </p>
            </>
          )}
          <p className="text-xs text-gray-400 font-mono">{status.bucket}/{status.key}</p>
        </div>
      ) : null}

      {message && (
        <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-blue-700 text-sm">{message}</p>
        </div>
      )}

      <div className="flex gap-3 mt-6">
        <button
          onClick={upload}
          disabled={uploading}
          className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2 rounded-lg disabled:opacity-50"
        >
          {uploading ? 'Uploading…' : 'Upload to S3'}
        </button>
        <button
          onClick={restore}
          disabled={restoring || !status?.exists}
          className="flex-1 bg-gray-600 hover:bg-gray-700 text-white text-sm font-medium py-2 rounded-lg disabled:opacity-50"
        >
          {restoring ? 'Restoring…' : 'Restore from S3'}
        </button>
      </div>
    </div>
  )
}
