import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api/client'

interface WordStats {
  total_words: number
  unprocessed: number
  pending_image: number
  draft: number
  approved: number
  rejected: number
}

function StatCard({
  label,
  value,
  color,
  onClick,
}: {
  label: string
  value: number
  color: string
  onClick?: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`bg-white rounded-xl border border-gray-200 p-6 text-left w-full transition-shadow ${
        onClick ? 'hover:shadow-md cursor-pointer' : 'cursor-default'
      }`}
    >
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{value.toLocaleString()}</p>
    </button>
  )
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<WordStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get('/words/stats')
      .then(res => setStats(res.data))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="p-8">
      <h2 className="text-xl font-semibold text-gray-900 mb-2">Dashboard</h2>
      <p className="text-sm text-gray-500 mb-6">Overview of the Quran vocabulary illustration pipeline.</p>

      {loading || !stats ? (
        <p className="text-gray-500 text-sm">Loading…</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard label="Total Words" value={stats.total_words} color="text-gray-900" />
            <StatCard
              label="Approved"
              value={stats.approved}
              color="text-green-600"
              onClick={() => navigate('/words?status=approved')}
            />
            <StatCard
              label="Pending Review"
              value={stats.draft}
              color="text-amber-600"
              onClick={() => navigate('/words?status=draft')}
            />
            <StatCard
              label="Pending Image"
              value={stats.pending_image}
              color="text-blue-600"
              onClick={() => navigate('/words?status=pending_image')}
            />
            <StatCard
              label="Rejected"
              value={stats.rejected}
              color="text-red-600"
              onClick={() => navigate('/words?status=rejected')}
            />
            <StatCard
              label="Not Started"
              value={stats.unprocessed}
              color="text-gray-400"
              onClick={() => navigate('/words?status=unprocessed')}
            />
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Progress</h3>
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
                <div
                  className="bg-green-500 h-full rounded-full transition-all"
                  style={{
                    width: `${((stats.approved / stats.total_words) * 100).toFixed(1)}%`,
                  }}
                />
              </div>
              <span className="text-sm text-gray-500 whitespace-nowrap">
                {((stats.approved / stats.total_words) * 100).toFixed(1)}% approved
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
