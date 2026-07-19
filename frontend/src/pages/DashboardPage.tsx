import { useEffect, useState } from 'react'
import api from '../api/client'

interface Stats { total: number; approved: number; draft: number; rejected: number }

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{value}</p>
    </div>
  )
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats>({ total: 0, approved: 0, draft: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/images/', { params: { page: 1, page_size: 1 } }),
      api.get('/images/', { params: { page: 1, page_size: 1, status: 'approved' } }),
      api.get('/images/', { params: { page: 1, page_size: 1, status: 'draft' } }),
      api.get('/images/', { params: { page: 1, page_size: 1, status: 'rejected' } }),
    ]).then(([all, approved, draft, rejected]) => {
      setStats({
        total: all.data.total,
        approved: approved.data.total,
        draft: draft.data.total,
        rejected: rejected.data.total,
      })
    }).finally(() => setLoading(false))
  }, [])

  return (
    <div className="p-8">
      <h2 className="text-xl font-semibold text-gray-900 mb-6">Dashboard</h2>
      {loading ? (
        <p className="text-gray-500 text-sm">Loading…</p>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Images" value={stats.total} color="text-gray-900" />
          <StatCard label="Approved" value={stats.approved} color="text-green-600" />
          <StatCard label="Pending Review" value={stats.draft} color="text-amber-600" />
          <StatCard label="Rejected" value={stats.rejected} color="text-red-600" />
        </div>
      )}
    </div>
  )
}
