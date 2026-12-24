'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getWhatsAppUrl } from '@/lib/whatsapp';

type JobStatus =
  | 'quoted_confirmed'
  | 'design'
  | 'approved'
  | 'printing'
  | 'finishing'
  | 'ready'
  | 'delivered';

interface CustomerOption {
  id: string;
  name: string;
  phone: string;
}

interface JobRow {
  id: string;
  job_no: string;
  service_type: string;
  qty: number;
  dimensions: string | null;
  paper_spec: string | null;
  color_mode: string | null;
  sides: string | null;
  finishing: string | null;
  artwork_url: string | null;
  proof_approved: boolean;
  assigned_staff: string | null;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: JobStatus;
  quoted_amount: number;
  estimated_cost: number;
  customers: { name: string; phone: string } | null;
}

const JOB_STATUSES: { value: JobStatus; label: string }[] = [
  { value: 'quoted_confirmed', label: 'Quoted Confirmed' },
  { value: 'design', label: 'Design' },
  { value: 'approved', label: 'Approved' },
  { value: 'printing', label: 'Printing' },
  { value: 'finishing', label: 'Finishing' },
  { value: 'ready', label: 'Ready' },
  { value: 'delivered', label: 'Delivered' },
];

export default function JobsManager({
  branchId,
  branchCode,
}: {
  branchId: string;
  branchCode: string;
}) {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const [customerId, setCustomerId] = useState('');
  const [serviceType, setServiceType] = useState('A3 Color Poster');
  const [qty, setQty] = useState<number>(100);
  const [dimensions, setDimensions] = useState('A3');
  const [paperSpec, setPaperSpec] = useState('Art Paper 170gsm');
  const [colorMode, setColorMode] = useState('Full Color');
  const [sides, setSides] = useState('single');
  const [finishing, setFinishing] = useState('Matt Lamination');
  const [artworkUrl, setArtworkUrl] = useState('');
  const [assignedStaff, setAssignedStaff] = useState('');
  const [priority, setPriority] = useState<JobRow['priority']>('normal');
  const [quotedAmount, setQuotedAmount] = useState<number>(0);
  const [estimatedCost, setEstimatedCost] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  async function loadData() {
    if (!branchId) return;
    const [{ data: custData }, { data: jobData }] = await Promise.all([
      supabase.from('customers').select('id, name, phone').order('name'),
      supabase
        .from('jobs')
        .select(
          `
          id, job_no, service_type, qty, dimensions, paper_spec, color_mode, sides,
          finishing, artwork_url, proof_approved, assigned_staff, priority, status,
          quoted_amount, estimated_cost, customers ( name, phone )
        `
        )
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false }),
    ]);

    const cList = (custData as CustomerOption[]) ?? [];
    setCustomers(cList);
    if (cList.length > 0 && !customerId) setCustomerId(cList[0].id);
    setJobs((jobData as unknown as JobRow[]) ?? []);
  }

  useEffect(() => {
    loadData();
  }, [branchId]);

  async function handleCreateJob(e: React.FormEvent) {
    e.preventDefault();
    if (!branchId || !customerId || !serviceType.trim()) return;
    setSaving(true);

    const jobNo = `PR-${Date.now().toString().slice(-6)}`;
    const { error } = await supabase.from('jobs').insert({
      branch_id: branchId,
      customer_id: customerId,
      job_no: jobNo,
      service_type: serviceType.trim(),
      qty: Number(qty) || 1,
      dimensions: dimensions.trim() || null,
      paper_spec: paperSpec.trim() || null,
      color_mode: colorMode.trim() || null,
      sides,
      finishing: finishing.trim() || null,
      artwork_url: artworkUrl.trim() || null,
      assigned_staff: assignedStaff.trim() || null,
      priority,
      status: 'quoted_confirmed',
      quoted_amount: Number(quotedAmount) || 0,
      estimated_cost: Number(estimatedCost) || 0,
    });

    setSaving(false);
    if (!error) {
      setArtworkUrl('');
      setQuotedAmount(0);
      setEstimatedCost(0);
      loadData();
    }
  }

  async function updateStatus(jobId: string, status: JobStatus) {
    await supabase.from('jobs').update({ status }).eq('id', jobId);
    loadData();
  }

  async function toggleProof(job: JobRow) {
    const next = !job.proof_approved;
    await supabase
      .from('jobs')
      .update({
        proof_approved: next,
        proof_approved_at: next ? new Date().toISOString() : null,
      })
      .eq('id', job.id);
    loadData();
  }

  const visibleJobs =
    filterStatus === 'all' ? jobs : jobs.filter((j) => j.status === filterStatus);

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateJob}
        className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              New Print Job Ticket ({branchCode || '-'})
            </h2>
            <p className="text-xs text-slate-400">
              Specs, GSM/paper, sides, finishing, artwork link &amp; cost estimate
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            placeholder="Service (e.g., Business Card)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            required
          />

          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
            placeholder="Qty"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <input
            value={dimensions}
            onChange={(e) => setDimensions(e.target.value)}
            placeholder="Size / Dimensions (e.g. 90x54mm)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <input
            value={paperSpec}
            onChange={(e) => setPaperSpec(e.target.value)}
            placeholder="Paper / GSM"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <input
            value={colorMode}
            onChange={(e) => setColorMode(e.target.value)}
            placeholder="Color Mode"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <select
            value={sides}
            onChange={(e) => setSides(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          >
            <option value="single">Single-Sided</option>
            <option value="double">Double-Sided</option>
          </select>

          <input
            value={finishing}
            onChange={(e) => setFinishing(e.target.value)}
            placeholder="Finishing (Lamination / Binding)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <input
            value={artworkUrl}
            onChange={(e) => setArtworkUrl(e.target.value)}
            placeholder="Artwork / Proof Link (optional)"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <input
            value={assignedStaff}
            onChange={(e) => setAssignedStaff(e.target.value)}
            placeholder="Assigned Designer / Operator"
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          />

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as JobRow['priority'])}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
          >
            <option value="low">Low Priority</option>
            <option value="normal">Normal Priority</option>
            <option value="high">High Priority</option>
            <option value="urgent">Urgent</option>
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={quotedAmount || ''}
              onChange={(e) => setQuotedAmount(Number(e.target.value))}
              placeholder="Quote Rs."
              className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-white"
            />
            <input
              type="number"
              min={0}
              value={estimatedCost || ''}
              onChange={(e) => setEstimatedCost(Number(e.target.value))}
              placeholder="Est. Cost"
              className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !customerId}
          className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-5 py-2.5 text-sm disabled:opacity-50"
        >
          {saving ? 'Creating Job...' : '+ Create Job Ticket'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">
            Production Queue ({visibleJobs.length})
          </h3>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white"
          >
            <option value="all">All Stages</option>
            {JOB_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Job No</th>
                <th className="py-2 pr-3">Customer &amp; Spec</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Proof</th>
                <th className="py-2 pr-3">Stage</th>
                <th className="py-2 pr-3">Quote / Est.</th>
                <th className="py-2">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visibleJobs.map((job) => {
                const statusLabel =
                  JOB_STATUSES.find((s) => s.value === job.status)?.label ?? job.status;
                const waMsg = `DK Print (${branchCode}) - Job #${job.job_no}\n${job.service_type} (${job.qty}) - Status: ${statusLabel}`;
                const waUrl = job.customers?.phone
                  ? getWhatsAppUrl(job.customers.phone, waMsg)
                  : '#';

                return (
                  <tr key={job.id}>
                    <td className="py-3 pr-3 font-mono text-xs text-emerald-400">
                      {job.job_no}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-medium text-white">
                        {job.customers?.name ?? '-'} • {job.service_type}
                      </div>
                      <div className="text-xs text-slate-400">
                        {[job.dimensions, job.paper_spec, job.color_mode, job.finishing]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-slate-200">{job.qty}</td>
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleProof(job)}
                        className={`rounded-full px-2.5 py-0.5 text-xs ${
                          job.proof_approved
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {job.proof_approved ? 'Approved' : 'Pending'}
                      </button>
                    </td>
                    <td className="py-3 pr-3">
                      <select
                        value={job.status}
                        onChange={(e) => updateStatus(job.id, e.target.value as JobStatus)}
                        className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
                      >
                        {JOB_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 pr-3 text-xs">
                      <div className="text-white">
                        Rs. {Number(job.quoted_amount).toLocaleString()}
                      </div>
                      <div className="text-slate-400">
                        Cost: Rs. {Number(job.estimated_cost).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-3">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded bg-green-600/20 border border-green-500/40 text-green-300 px-2.5 py-1 text-xs hover:bg-green-600/30"
                      >
                        Status
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}