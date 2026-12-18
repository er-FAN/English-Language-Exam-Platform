import { useState } from 'react';
import { MODULE_BOUNDARIES } from '../data/blueprintData';

type DiagramTab = 'topology' | 'dataflow' | 'telemetry';

export function ArchitectureSection() {
  const [tab, setTab] = useState<DiagramTab>('topology');

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Architecture Diagrams &amp; Module Boundaries
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          Three isolated runtime entry points plus BullMQ workers over a single PostgreSQL cluster,
          Redis, and separate-origin MinIO storage.
        </p>
      </div>

      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Architecture diagram views"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1"
        >
          {(
            [
              { id: 'topology', label: 'Component Topology' },
              { id: 'dataflow', label: 'Pre-Download & Sync Flow' },
              { id: 'telemetry', label: 'Telemetry Pipeline' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200 bg-slate-50/40 p-4">
          {tab === 'topology' && <TopologyDiagram />}
          {tab === 'dataflow' && <DataFlowDiagram />}
          {tab === 'telemetry' && <TelemetryDiagram />}
        </div>
      </div>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">12 Bounded Hexagonal Modules</h2>
          <p className="text-sm text-slate-600">
            Internal layering: domain → application → infrastructure → transport. Cross-module DB
            access is prohibited via ESLint boundary rules.
          </p>
        </div>
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Module</th>
                <th className="px-4 py-2.5 text-start">Responsibility</th>
                <th className="px-4 py-2.5 text-start">Public Interface</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">DB Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {MODULE_BOUNDARIES.map((mod) => (
                <tr key={mod.name} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono text-xs font-medium text-blue-800 whitespace-nowrap">
                    {mod.name}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">{mod.responsibility}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                    {mod.publicInterface}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {mod.dbRole}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Scale-Out Path (Stages 1 → 3)</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="text-xs font-medium text-blue-700">Stage 1 · Implemented First</p>
            <p className="text-sm font-semibold text-slate-900">Single Node Docker Compose</p>
            <p className="text-xs leading-relaxed text-slate-600">
              500–800 concurrent on 4 vCPU / 8 GB NVMe. Nginx, 3 Fastify apps, BullMQ workers,
              PgBouncer + PostgreSQL, Redis, MinIO, Prometheus/Grafana.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Stage 2 · Growth</p>
            <p className="text-sm font-semibold text-slate-900">1,500–3,500 Concurrent</p>
            <p className="text-xs leading-relaxed text-slate-600">
              Separate PostgreSQL primary + read replica for analytics/reports, dedicated Redis,
              2× stateless Exam API instances behind Nginx upstream.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Stage 3 · Horizon</p>
            <p className="text-sm font-semibold text-slate-900">10,000+ Concurrent</p>
            <p className="text-xs leading-relaxed text-slate-600">
              CDN for immutable signed bundles &amp; audio, horizontal Exam API autoscaling, and
              drop-in Rust rewrite of Telemetry Ingest &amp; Similarity Worker.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function TopologyDiagram() {
  return (
    <svg
      viewBox="0 0 880 340"
      className="h-auto w-full min-w-[680px]"
      role="img"
      aria-label="Component topology diagram showing Nginx edge, Exam API, Admin API, Telemetry Ingest, Workers, PostgreSQL with PgBouncer, Redis, and MinIO"
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
        </marker>
      </defs>
      {/* Zone labels */}
      <text x="16" y="22" fontSize="11" fontWeight="600" fill="#475569">PUBLIC BROWSER CLIENTS</text>
      <text x="230" y="22" fontSize="11" fontWeight="600" fill="#475569">EDGE</text>
      <text x="410" y="22" fontSize="11" fontWeight="600" fill="#475569">RUNTIME SERVICES (INTERNAL NETWORK)</text>
      <text x="690" y="22" fontSize="11" fontWeight="600" fill="#475569">DATA &amp; STORAGE</text>

      {/* Clients */}
      <rect x="16" y="50" width="164" height="68" rx="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
      <text x="28" y="76" fontSize="12" fontWeight="600" fill="#0F172A">Student PWA (Exam)</text>
      <text x="28" y="94" fontSize="10" fill="#475569">SW + IndexedDB cache</text>
      <text x="28" y="108" fontSize="10" fill="#475569">RTL / LTR · No cam/mic</text>

      <rect x="16" y="160" width="164" height="64" rx="6" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
      <text x="28" y="186" fontSize="12" fontWeight="600" fill="#0F172A">Admin / Grader SPA</text>
      <text x="28" y="204" fontSize="10" fill="#475569">Lazy chunk · 2FA required</text>

      {/* Nginx */}
      <rect x="224" y="88" width="128" height="106" rx="6" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="1.5" />
      <text x="238" y="118" fontSize="12" fontWeight="600" fill="#1E3A8A">Nginx Edge</text>
      <text x="238" y="136" fontSize="10" fill="#1E40AF">TLS 1.3 · HSTS</text>
      <text x="238" y="151" fontSize="10" fill="#1E40AF">Rate limits · WAF</text>
      <text x="238" y="166" fontSize="10" fill="#1E40AF">Brotli · CSP headers</text>

      {/* Services */}
      <rect x="404" y="46" width="210" height="58" rx="6" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="1.2" />
      <text x="418" y="70" fontSize="12" fontWeight="600" fill="#0F172A">Exam API (Fastify)</text>
      <text x="418" y="88" fontSize="10" fill="#475569">role_exam_api · Key-free views + RLS</text>

      <rect x="404" y="118" width="210" height="56" rx="6" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
      <text x="418" y="142" fontSize="12" fontWeight="600" fill="#0F172A">Admin API (Subdomain)</text>
      <text x="418" y="159" fontSize="10" fill="#475569">role_admin_api · TOTP / Passkey</text>

      <rect x="404" y="188" width="210" height="56" rx="6" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
      <text x="418" y="212" fontSize="12" fontWeight="600" fill="#0F172A">Telemetry Ingest</text>
      <text x="418" y="229" fontSize="10" fill="#475569">Write-only · Rust-ready boundary</text>

      <rect x="404" y="260" width="210" height="58" rx="6" fill="#F8FAFC" stroke="#475569" strokeWidth="1.2" strokeDasharray="4 3" />
      <text x="418" y="284" fontSize="12" fontWeight="600" fill="#0F172A">BullMQ Workers</text>
      <text x="418" y="301" fontSize="10" fill="#475569">Flush · Risk · Similarity · AI · Stats</text>

      {/* Data */}
      <rect x="682" y="46" width="180" height="72" rx="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
      <text x="696" y="72" fontSize="12" fontWeight="600" fill="#0F172A">PostgreSQL 16</text>
      <text x="696" y="89" fontSize="10" fill="#475569">Via PgBouncer (tx mode)</text>
      <text x="696" y="104" fontSize="10" fill="#475569">JSONB · Partitions · RLS</text>

      <rect x="682" y="138" width="180" height="68" rx="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
      <text x="696" y="164" fontSize="12" fontWeight="600" fill="#0F172A">Redis 7</text>
      <text x="696" y="181" fontSize="10" fill="#475569">Sessions · Timers · Keys</text>
      <text x="696" y="195" fontSize="10" fill="#475569">Streams (stream:telemetry)</text>

      <rect x="682" y="228" width="180" height="64" rx="6" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
      <text x="696" y="254" fontSize="12" fontWeight="600" fill="#0F172A">MinIO (S3 Origin)</text>
      <text x="696" y="271" fontSize="10" fill="#475569">Audio/Images · Range req</text>

      {/* Arrows */}
      <line x1="180" y1="84" x2="224" y2="122" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="180" y1="192" x2="224" y2="162" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="352" y1="120" x2="404" y2="75" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="352" y1="142" x2="404" y2="146" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="352" y1="168" x2="404" y2="216" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />

      <line x1="614" y1="75" x2="682" y2="75" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="614" y1="146" x2="682" y2="95" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="614" y1="216" x2="682" y2="174" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="614" y1="286" x2="682" y2="188" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="614" y1="274" x2="682" y2="108" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
      <line x1="614" y1="158" x2="682" y2="250" stroke="#475569" strokeWidth="1.2" markerEnd="url(#arrow)" />
    </svg>
  );
}

function DataFlowDiagram() {
  const steps = [
    { phase: 'T-30 to T-10 min', title: 'Link Exchange & Pre-check', desc: 'Validate SHA-256 token + PIN + device lock. Download signed Brotli key-free bundle (300 KB–2 MB) into SW + IndexedDB.' },
    { phase: 'T=0 (Jittered)', title: 'Server-Authoritative Start', desc: 'POST /start sets deadline_at in Redis with TTL. Client countdown syncs against serverNow.' },
    { phase: 'Every 30–60s ±25%', title: 'Combined Delta Sync', desc: 'ONE request merges response deltas (<5 KB), telemetry batch, and heartbeat. Idempotent via seq + idempotencyKey.' },
    { phase: 'On pagehide', title: 'Resilient Beacon', desc: 'navigator.sendBeacon flushes compact pending telemetry JSON without blocking tab unload.' },
    { phase: 'T=End (+30s grace)', title: 'Queued Idempotent Submit', desc: 'POST /submit checks server deadline, returns 202 Accepted, enqueues attempt.finalize in BullMQ.' },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-5">
      {steps.map((step, idx) => (
        <div key={step.title} className="rounded-md border border-slate-200 bg-white p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-mono text-blue-700">
            <span>0{idx + 1}</span>
            <span>{step.phase}</span>
          </div>
          <p className="text-sm font-semibold text-slate-900">{step.title}</p>
          <p className="text-xs leading-relaxed text-slate-600">{step.desc}</p>
        </div>
      ))}
    </div>
  );
}

function TelemetryDiagram() {
  const stages = [
    { title: 'Browser Collector', note: 'Throttled listeners, relative ms timestamps, typing stats only (NO keylogging).' },
    { title: 'Batched Envelope', note: 'Piggybacked on /sync or /ingest/v1/events. Ring buffer in IndexedDB on outage.' },
    { title: 'Telemetry Ingest', note: 'Zod-lite check → XADD stream:telemetry → HTTP 202 in < 5 ms. Rust-ready.' },
    { title: 'Batch Flusher', note: 'Worker reads XREADGROUP, inserts ~500 rows per query into monthly partitions.' },
    { title: 'Risk & Similarity', note: 'Explainable weighted score + MinHash/shingling worker → human review queue.' },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-5">
        {stages.map((st, idx) => (
          <div key={st.title} className="rounded-md border border-slate-200 bg-white p-3.5 space-y-1.5">
            <p className="font-mono text-xs text-slate-500">Stage {idx + 1}</p>
            <p className="text-sm font-semibold text-slate-900">{st.title}</p>
            <p className="text-xs leading-relaxed text-slate-600">{st.note}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-600">
        <strong>Graceful degradation invariant:</strong> If Telemetry Ingest, Redis Streams, or
        Workers are temporarily unavailable, student exam delivery, autosave, and submit continue
        unaffected.
      </p>
    </div>
  );
}
