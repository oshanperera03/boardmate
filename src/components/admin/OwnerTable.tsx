import { useState } from 'react'
import { Check, Eye, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alert, secondaryButtonClass, StatusPill } from '../common/UI'
import type { UserProfile } from '../../types/user'
import { getAppErrorMessage } from '../../utils/validation'

interface OwnerTableProps {
  users: UserProfile[]
  empty: string
  formatDate: (value: UserProfile['createdAt']) => string
  onReview?: (uid: string, decision: 'approve' | 'reject', reason?: string) => Promise<void>
}

export function OwnerTable({ users, empty, formatDate, onReview }: OwnerTableProps) {
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyUid, setBusyUid] = useState('')
  const [error, setError] = useState('')

  async function act(uid: string, decision: 'approve' | 'reject') {
    setError('')
    if (decision === 'reject' && !reasons[uid]?.trim()) {
      setError('Add a rejection reason before rejecting an owner.')
      return
    }
    if (!onReview) return
    setBusyUid(uid)
    try {
      await onReview(uid, decision, reasons[uid])
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusyUid('')
    }
  }

  if (!users.length) return <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center text-sm text-slate-500">{empty}</div>
  return (
    <>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Owner</th><th className="px-5 py-3">Contact</th><th className="px-5 py-3">Registered</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((user) => (
              <tr key={user.uid} className="align-top">
                <td className="px-5 py-4"><p className="font-semibold text-slate-800">{user.fullName}</p><p className="mt-1 text-xs text-slate-500">{user.uid}</p></td>
                <td className="px-5 py-4 text-slate-600"><p>{user.email}</p><p className="mt-1 text-xs">{user.phoneNumber}</p></td>
                <td className="px-5 py-4 text-slate-600">{formatDate(user.createdAt)}</td>
                <td className="px-5 py-4"><StatusPill tone={user.accountStatus === 'suspended' ? 'red' : user.approvalStatus === 'approved' ? 'green' : user.approvalStatus === 'rejected' ? 'red' : 'amber'}>{user.accountStatus === 'suspended' ? 'Suspended' : user.approvalStatus}</StatusPill></td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/admin/owners/${user.uid}`} className={`${secondaryButtonClass} min-h-9 px-3 py-1.5`}><Eye size={15} /> Details</Link>
                    {onReview && user.approvalStatus === 'pending' && <>
                      <input aria-label={`Rejection reason for ${user.fullName}`} className="h-9 w-40 rounded-md border border-slate-200 px-2 text-xs" placeholder="Reason if rejecting" value={reasons[user.uid] || ''} onChange={(event) => setReasons({ ...reasons, [user.uid]: event.target.value })} />
                      <button onClick={() => act(user.uid, 'approve')} disabled={busyUid === user.uid} className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"><Check size={14} /> Approve</button>
                      <button onClick={() => act(user.uid, 'reject')} disabled={busyUid === user.uid} className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"><X size={14} /> Reject</button>
                    </>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
