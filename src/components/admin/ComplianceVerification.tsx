import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ShieldCheck, Search, Download, CheckCircle2, XCircle, AlertTriangle, Clock, Globe, ChevronRight, RefreshCw, MoreVertical } from 'lucide-react';
import { fetchComplianceVerifications, fetchComplianceAlerts, updateKycStatus, type ApiComplianceVerification, type ApiComplianceAlert } from '../../lib/dashboardApi';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { toast } from 'sonner';

export const ComplianceVerification = ({ onNavigateToAuditLog }: { onNavigateToAuditLog?: () => void } = {}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(false);
  const [verifications, setVerifications] = useState<ApiComplianceVerification[]>([]);
  const [alerts, setAlerts] = useState<ApiComplianceAlert[]>([]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [vRes, aRes] = await Promise.all([
        fetchComplianceVerifications(),
        fetchComplianceAlerts(),
      ]);
      setVerifications(Array.isArray(vRes) ? vRes : []);
      setAlerts(Array.isArray(aRes) ? aRes : []);
    } catch {
      toast.error('Failed to load compliance data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredVerifications = useMemo(() =>
    verifications.filter((v) =>
      (v.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        v.id.includes(searchTerm) ||
        v.countryName.toLowerCase().includes(searchTerm.toLowerCase())) &&
      (statusFilter === 'All' || v.status === statusFilter)
    ), [searchTerm, statusFilter, verifications]);

  const statusToApi = (status: string) => {
    const map: Record<string, string> = {
      Approved: 'approved',
      Rejected: 'rejected',
      Flagged: 'flagged',
      'Under Review': 'under_review',
      Pending: 'pending',
      Draft: 'draft',
    };
    return map[status] || status.toLowerCase().replace(/\s+/g, '_');
  };

  const updateEntityStatus = async (id: string, status: string) => {
    setVerifications((prev) => prev.map((v) => (v.id === id ? { ...v, status, updated: 'Just now' } : v)));
    try {
      await updateKycStatus(id, statusToApi(status));
    } catch {
      toast.error('Failed to save. Please refresh.');
      void loadData();
    }
  };

  const handleExport = () => {
    const headers = ['id', 'name', 'type', 'status', 'score', 'countryName', 'docs', 'totalDocs', 'updated'];
    const rows = filteredVerifications.map((v) => headers.map((h) => String((v as any)[h] ?? '')));
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compliance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Export downloaded');
  };

  const handleRefresh = async () => {
    await loadData();
    toast.success('Refreshed');
  };

  const activeAlerts = alerts.filter((a) => a.status === 'Open');
  const pendingCount = verifications.filter((v) => v.status === 'Pending' || v.status === 'Under Review' || v.status === 'Draft').length;
  const approvedCount = verifications.filter((v) => v.status === 'Approved').length;
  const flaggedCount = verifications.filter((v) => v.status === 'Flagged').length;
  const rejectedCount = verifications.filter((v) => v.status === 'Rejected').length;
  const STATUS_FILTERS = ['All', 'Approved', 'Under Review', 'Pending', 'Flagged', 'Rejected'];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 lg:p-8">
      <div className="max-w-[1400px] mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2">
              <span>Dashboard</span><ChevronRight className="w-3 h-3" /><span className="font-medium text-slate-600 dark:text-slate-300">Compliance</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Compliance & Verification</h1>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleRefresh} className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors">
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={handleExport} className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors flex items-center gap-2">
              <Download className="w-4 h-4" /> Export
            </button>
          </div>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { title: 'Total', value: verifications.length, sub: `${approvedCount} approved`, badge: `${pendingCount} pending`, color: 'emerald' },
            { title: 'Approved', value: approvedCount, badge: 'Verified', color: 'emerald' },
            { title: 'Flagged', value: flaggedCount, badge: flaggedCount > 0 ? 'Review needed' : 'Clear', color: flaggedCount > 0 ? 'rose' : 'emerald' },
            { title: 'Rejected', value: rejectedCount, badge: rejectedCount > 0 ? 'Action needed' : 'None', color: rejectedCount > 0 ? 'rose' : 'emerald' },
          ].map((card) => (
            <div key={card.title} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-medium text-slate-500">{card.title}</p>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${card.color === 'rose' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{card.badge}</span>
              </div>
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white">{card.value}</p>
              {card.sub && <p className="text-xs text-slate-400 mt-1">{card.sub}</p>}
            </div>
          ))}
        </div>

        {/* Alerts */}
        {activeAlerts.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" /> Compliance Alerts
              </h2>
              <span className="text-[10px] font-bold bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full">{activeAlerts.length} Active</span>
            </div>
            <div className="space-y-2">
              {activeAlerts.map((alert: any) => (
                <div key={alert.id} className="flex items-center justify-between p-3 rounded-xl bg-rose-50/60 border border-rose-100">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{alert.entity}</p>
                      <p className="text-xs text-slate-500">{alert.issue}</p>
                    </div>
                  </div>
                  <button className="text-xs font-bold text-emerald-600 hover:text-emerald-700 px-3 py-1 rounded-lg hover:bg-emerald-50 transition-colors">Review</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Table */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center gap-6">
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500/20 text-slate-700 dark:text-slate-300 placeholder:text-slate-400" />
            </div>
            <div className="flex items-center gap-2">
              {STATUS_FILTERS.map((s) => (
                <button key={s} onClick={() => setStatusFilter(s)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${statusFilter === s ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 hover:bg-slate-100'}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-50 dark:border-slate-800">
                  {['Entity', 'Status', 'Score', 'Country', 'Docs', 'Updated', 'Actions'].map((h) => (
                    <th key={h} className={`px-6 py-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider ${h === 'Actions' ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>{Array.from({ length: 7 }).map((_, j) => (
                      <td key={j} className="px-6 py-4"><div className="h-4 bg-slate-100 rounded animate-pulse" /></td>
                    ))}</tr>
                  ))
                ) : filteredVerifications.length > 0 ? (
                  filteredVerifications.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="bg-emerald-50 text-emerald-700 text-xs font-bold">{item.avatar}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{item.name}</p>
                            <p className="text-[10px] text-slate-400 uppercase font-bold">{item.type}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                          item.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' :
                          item.status === 'Under Review' || item.status === 'Pending' || item.status === 'Draft' ? 'bg-amber-50 text-amber-700' :
                          item.status === 'Flagged' ? 'bg-orange-50 text-orange-700' :
                          'bg-rose-50 text-rose-700'}`}>{item.status}</span>
                      </td>
                      <td className="px-6 py-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-bold w-8 ${item.score > 85 ? 'text-emerald-600' : item.score > 70 ? 'text-amber-500' : 'text-rose-500'}`}>{item.score}%</span>
                          <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${item.score > 85 ? 'bg-emerald-500' : item.score > 70 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${item.score}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                          <Globe className="w-3.5 h-3.5 text-slate-300" />{item.countryName || '—'}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-xs font-semibold text-slate-600 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">{item.docs}/{item.totalDocs}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <Clock className="w-3 h-3" />{item.updated}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => { updateEntityStatus(item.id, 'Approved'); toast.success(`${item.name} approved`); }}
                            title="Approve" className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors">
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => { updateEntityStatus(item.id, 'Rejected'); toast.error(`${item.name} rejected`); }}
                            title="Reject" className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors">
                            <XCircle className="w-4 h-4" />
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                                <MoreVertical className="w-4 h-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => { updateEntityStatus(item.id, 'Flagged'); toast.info(`${item.name} flagged`); }}>
                                <AlertTriangle className="w-4 h-4 mr-2" /> Escalate
                              </DropdownMenuItem>
                              {onNavigateToAuditLog && (
                                <DropdownMenuItem onClick={onNavigateToAuditLog}>
                                  <ShieldCheck className="w-4 h-4 mr-2" /> Audit Logs
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center">
                          <ShieldCheck className="w-6 h-6 text-slate-300" />
                        </div>
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No verifications found</p>
                        <p className="text-xs text-slate-400">{searchTerm || statusFilter !== 'All' ? 'Try adjusting your search or filters.' : 'Verifications will appear here once users submit KYC documents.'}</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-4 border-t border-slate-50 dark:border-slate-800 bg-slate-50/50">
            <p className="text-xs text-slate-400">Showing <span className="font-semibold text-slate-700">{filteredVerifications.length}</span> of <span className="font-semibold text-slate-700">{verifications.length}</span> verifications</p>
          </div>
        </div>
      </div>
    </div>
  );
};
