import { useMemo, useState } from 'react';
import { Check, Play, ShieldAlert } from 'lucide-react';
import { SEED_AI_AGENT_CONFIGS, SEED_PROMPT_TEMPLATES } from '../../data/phase7Seed';
import {
  confirmAiLogEntry,
  evaluateLoadTestThresholds,
  invokeAiAgent,
  LOCAL_SELF_HOSTED_ADAPTER,
  SIMULATED_OUTAGE_ADAPTER,
  type AiAgentConfig,
  type AiAgentKey,
  type AiInvocationLog,
  type AiInvocationStatus,
} from '../../domain/aiAgentLayer';

type Phase7Tab = 'agents' | 'templates' | 'ops';

interface AiAndOpsViewProps {
  readonly reviewerEmail: string;
  readonly locale: 'en' | 'fa';
  readonly onRecordAudit: (action: string, entityId: string, summary: string) => void;
}

const DEFAULT_INPUTS: Readonly<Record<AiAgentKey, string>> = {
  writing_scoring_suggestion:
    'Contact sara.ahmadi@example.edu if needed. Public transit reduces urban congestion and air pollution when fares stay affordable. Investing in reliable bus lanes also encourages commuters to leave private cars at home during rush hours.',
  question_draft_generator:
    'B2 reading inference about renewable energy microgrids in rural schools.',
  integrity_case_summary:
    'Mobile device: 2 tab_switch events (notification shade), 1 offline_gap of 42s, 0 paste_large, 0 similarity matches.',
  student_study_feedback:
    'Grammar 82%, Vocabulary 74%, Reading 86%, Listening 68%, Writing 70%.',
};

const STATUS_LABEL: Readonly<Record<AiInvocationStatus, string>> = {
  succeeded: 'Succeeded',
  degraded: 'Degraded (exam safe)',
  blocked_budget: 'Blocked (budget cap)',
  blocked_disabled: 'Blocked (disabled)',
  failed: 'Failed',
};

const STATUS_TONE: Readonly<Record<AiInvocationStatus, string>> = {
  succeeded: 'text-emerald-700',
  degraded: 'text-amber-700',
  blocked_budget: 'text-amber-700',
  blocked_disabled: 'text-slate-600',
  failed: 'text-rose-700',
};

export function AiAndOpsView({ reviewerEmail, locale, onRecordAudit }: AiAndOpsViewProps) {
  const isRtl = locale === 'fa';
  const [tab, setTab] = useState<Phase7Tab>('agents');

  const [configs, setConfigs] = useState<AiAgentConfig[]>([...SEED_AI_AGENT_CONFIGS]);
  const [selectedAgent, setSelectedAgent] = useState<AiAgentKey>('writing_scoring_suggestion');
  const [providerMode, setProviderMode] = useState<'local' | 'outage'>('local');
  const [rawInput, setRawInput] = useState<string>(DEFAULT_INPUTS.writing_scoring_suggestion);
  const [logs, setLogs] = useState<AiInvocationLog[]>([]);
  const [running, setRunning] = useState(false);

  // Interactive k6 threshold simulator
  const [simVus, setSimVus] = useState(800);
  const [simP95, setSimP95] = useState(340);
  const [simP99, setSimP99] = useState(890);
  const [simErrPct, setSimErrPct] = useState(0.04);

  const activeConfig = configs.find((c) => c.agentKey === selectedAgent) ?? configs[0];
  const activeTemplate = useMemo(
    () =>
      SEED_PROMPT_TEMPLATES.find((t) => t.agentKey === selectedAgent && t.status === 'active') ??
      SEED_PROMPT_TEMPLATES[0],
    [selectedAgent],
  );

  const latestLog = logs[0] ?? null;

  const totalTokensUsed = useMemo(
    () =>
      logs
        .filter((l) => l.status === 'succeeded' && !l.cacheHit)
        .reduce((acc, l) => acc + l.inputTokens + l.outputTokens, 0),
    [logs],
  );

  const loadEval = useMemo(
    () =>
      evaluateLoadTestThresholds({
        vus: simVus,
        p95Ms: simP95,
        p99Ms: simP99,
        errorRatePct: simErrPct,
      }),
    [simVus, simP95, simP99, simErrPct],
  );

  const handleSelectAgent = (key: AiAgentKey) => {
    setSelectedAgent(key);
    setRawInput(DEFAULT_INPUTS[key]);
  };

  const handleToggleAgent = (key: AiAgentKey) => {
    setConfigs((prev) =>
      prev.map((c) => (c.agentKey === key ? { ...c, enabled: !c.enabled } : c)),
    );
    const target = configs.find((c) => c.agentKey === key);
    if (target) {
      onRecordAudit(
        'ai_agent.toggled',
        key,
        `${target.enabled ? 'Disabled' : 'Enabled'} AI agent ${key}.`,
      );
    }
  };

  const handleRunAgent = async () => {
    if (!activeConfig || !activeTemplate) return;
    setRunning(true);
    try {
      const adapter = providerMode === 'local' ? LOCAL_SELF_HOSTED_ADAPTER : SIMULATED_OUTAGE_ADAPTER;
      const result = await invokeAiAgent({
        config: activeConfig,
        template: activeTemplate,
        rawInput,
        requestedBy: reviewerEmail,
        adapter,
        existingLogs: logs,
        maxRetries: 2,
      });
      setLogs((prev) => [result, ...prev]);
      onRecordAudit(
        `ai_agent.${result.status}`,
        result.id,
        `Ran ${result.agentKey} (v${result.templateVersion}, cacheHit=${result.cacheHit}, status=${result.status}).`,
      );
    } finally {
      setRunning(false);
    }
  };

  const handleConfirm = (logId: string) => {
    setLogs((prev) =>
      prev.map((l) => (l.id === logId ? confirmAiLogEntry(l, reviewerEmail) : l)),
    );
    onRecordAudit('ai_agent.confirmed', logId, `Human reviewer confirmed AI output ${logId}.`);
  };

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <p className="text-xs font-medium text-blue-700">
          Phase 7 · AI Agent Layer, Hardening, Load Tests &amp; Observability
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          {isRtl ? 'لایه هوش مصنوعی و عملیات' : 'AI Agents & Operations'}
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          {isRtl
            ? 'واسط مستقل از ارائه‌دهنده با حذف اطلاعات شخصی، سقف هزینه، کش، بازیابی از خطا و تایید انسانی. اگر این لایه خاموش باشد، آزمون‌ها بدون اختلال ادامه می‌یابند.'
            : 'Provider-agnostic adapter layer with PII redaction, feature toggles, budget caps, caching, retry degradation, and mandatory human confirmation.'}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-6 border-y border-slate-200 py-5 lg:grid-cols-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Registered Agents</p>
          <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
            {configs.filter((c) => c.enabled).length} / {configs.length}
          </p>
          <p className="text-xs text-slate-500">Enabled feature toggles</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Uncached Tokens Used</p>
          <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
            {totalTokensUsed}
          </p>
          <p className="text-xs text-slate-500">Local adapter cost: $0.00</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Invocation Logs</p>
          <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
            {logs.length}
          </p>
          <p className="text-xs text-slate-500">PII-redacted before storage</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-slate-500">k6 Target Headroom</p>
          <p dir="ltr" className={`font-mono text-2xl font-semibold tabular-nums text-slate-900 ${isRtl ? 'text-end' : ''}`}>
            500 → 800
          </p>
          <p className="text-xs text-slate-500">VUs · p95 &lt; 500 ms</p>
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Phase 7 sections"
        className="flex flex-nowrap overflow-x-auto gap-1 border-b border-slate-200"
      >
        {(
          [
            { id: 'agents', en: 'AI Agents & Registry', fa: 'عامل‌های هوشمند' },
            { id: 'templates', en: 'Prompt Templates & Logs', fa: 'قالب‌ها و لاگ‌ها' },
            { id: 'ops', en: 'Load Tests & Observability', fa: 'تست بار و پایش' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm transition-colors ${
                active
                  ? 'border-blue-700 font-semibold text-blue-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {isRtl ? item.fa : item.en}
            </button>
          );
        })}
      </div>

      {tab === 'agents' && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <h2 className="text-sm font-semibold text-slate-900">Agent Registry &amp; Feature Toggles</h2>
            <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
              {configs.map((cfg) => {
                const selected = cfg.agentKey === selectedAgent;
                return (
                  <div
                    key={cfg.agentKey}
                    className={`p-4 space-y-2 ${selected ? 'bg-blue-50/40' : 'bg-white'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleSelectAgent(cfg.agentKey)}
                        className="text-start min-w-0"
                      >
                        <p className="text-sm font-semibold text-slate-900">{cfg.label}</p>
                        <p dir="ltr" className="font-mono text-xs text-slate-500">
                          {cfg.agentKey}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAgent(cfg.agentKey)}
                        aria-pressed={cfg.enabled}
                        className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium ${
                          cfg.enabled
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-300 bg-white text-slate-600'
                        }`}
                      >
                        {cfg.enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                    <p dir="ltr" className={`text-xs text-slate-600 ${isRtl ? 'text-end' : ''}`}>
                      {cfg.description}
                    </p>
                    <p dir="ltr" className={`font-mono text-xs tabular-nums text-slate-500 ${isRtl ? 'text-end' : ''}`}>
                      Cap: {cfg.dailyTokenCap.toLocaleString()} tok/day · ${cfg.monthlyUsdCap}/mo
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-500">
              External provider keys live strictly in server-side Docker secrets or environment
              variables — never exposed in client UI.
            </p>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Run {activeConfig.label}
                </h2>
                <p className="text-xs text-slate-500">
                  Active template: <span className="font-mono">v{activeTemplate.version}</span> ·
                  Human confirmation mandatory
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <span>Adapter:</span>
                <select
                  value={providerMode}
                  onChange={(e) => setProviderMode(e.target.value as 'local' | 'outage')}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="local">Local Self-Hosted (Offline)</option>
                  <option value="outage">External Proxy (Simulate Outage)</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ai-input" className="block text-xs font-medium text-slate-700">
                Input payload (emails, phone numbers, and Bearer tokens are automatically redacted)
              </label>
              <textarea
                id="ai-input"
                rows={4}
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                className="w-full rounded-md border border-slate-300 p-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={running}
                onClick={() => void handleRunAgent()}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{running ? 'Running...' : 'Invoke Agent'}</span>
              </button>
              <span className="text-xs text-slate-500">
                Click twice with identical input to verify deterministic cache hit.
              </span>
            </div>

            {latestLog && (
              <section className="rounded-md border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-semibold ${STATUS_TONE[latestLog.status]}`}>
                      {STATUS_LABEL[latestLog.status]}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span dir="ltr" className="font-mono text-slate-600">
                      cache {latestLog.cacheHit ? 'HIT' : 'MISS'} ({latestLog.cacheKey})
                    </span>
                    <span className="text-slate-300">·</span>
                    <span dir="ltr" className="font-mono tabular-nums text-slate-600">
                      attempts: {latestLog.attemptsUsed}
                    </span>
                  </div>
                  {latestLog.status === 'succeeded' && (
                    <button
                      type="button"
                      disabled={latestLog.humanConfirmed}
                      onClick={() => handleConfirm(latestLog.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                        latestLog.humanConfirmed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>
                        {latestLog.humanConfirmed ? 'Confirmed by human' : 'Confirm Suggestion'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500">PII-Redacted Input Logged</p>
                  <p dir="ltr" className="rounded bg-slate-50 p-2.5 font-mono text-xs text-slate-700">
                    {latestLog.redactedInput}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500">Agent Output</p>
                  <p className="text-sm text-slate-900">{latestLog.redactedOutput}</p>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {tab === 'templates' && (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Versioned Prompt Templates</h2>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-start">Agent</th>
                    <th className="px-4 py-2.5 text-start">Version</th>
                    <th className="px-4 py-2.5 text-start">Status</th>
                    <th className="px-4 py-2.5 text-start">System Prompt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {SEED_PROMPT_TEMPLATES.map((tpl) => (
                    <tr key={tpl.id}>
                      <td dir="ltr" className="px-4 py-3 font-mono text-xs text-slate-900">
                        {tpl.agentKey}
                      </td>
                      <td dir="ltr" className="px-4 py-3 font-mono text-xs tabular-nums text-slate-700">
                        v{tpl.version}
                      </td>
                      <td
                        className={`px-4 py-3 text-xs capitalize ${
                          tpl.status === 'active' ? 'text-emerald-700 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {tpl.status}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{tpl.systemPrompt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Invocation Logs (Redacted)</h2>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-start">Agent</th>
                    <th className="px-4 py-2.5 text-start">Status</th>
                    <th className="px-4 py-2.5 text-start">Cache</th>
                    <th className="px-4 py-2.5 text-end">Tokens</th>
                    <th className="px-4 py-2.5 text-start">Confirmed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td dir="ltr" className="px-4 py-3 font-mono text-xs text-slate-900">
                        {log.agentKey} · v{log.templateVersion}
                      </td>
                      <td className={`px-4 py-3 text-xs ${STATUS_TONE[log.status]}`}>
                        {STATUS_LABEL[log.status]}
                      </td>
                      <td dir="ltr" className="px-4 py-3 font-mono text-xs text-slate-600">
                        {log.cacheHit ? 'HIT' : 'MISS'}
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-end font-mono text-xs tabular-nums text-slate-700">
                        {log.inputTokens + log.outputTokens}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {log.humanConfirmed ? `Yes (${log.confirmedBy})` : 'Pending'}
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                        No invocations yet. Run an agent from the AI Agents &amp; Registry tab.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'ops' && (
        <div className="space-y-8">
          <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50/50 p-4 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <p>
              <strong>Honesty Clause:</strong> The runnable k6 script at{' '}
              <span dir="ltr" className="font-mono">
                tests/load/exam-500-to-800.js
              </span>{' '}
              targets 500 → 800 VUs (start spike, 45s autosave steady state, submit spike). Actual
              production VPS benchmark numbers must be measured after deploying the Docker Compose
              stack to your 4 vCPU / 8 GB RAM NVMe host.
            </p>
          </div>

          <section className="rounded-md border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                k6 SLO Threshold Checker
              </h2>
              <span
                dir="ltr"
                className={`font-mono text-xs font-semibold ${
                  loadEval.pass ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {loadEval.summary}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <label className="space-y-1 text-xs text-slate-600">
                <span>Virtual Users (VUs)</span>
                <input
                  type="number"
                  value={simVus}
                  onChange={(e) => setSimVus(Number(e.target.value) || 0)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs text-slate-600">
                <span>p95 Latency (ms) · &lt; 500</span>
                <input
                  type="number"
                  value={simP95}
                  onChange={(e) => setSimP95(Number(e.target.value) || 0)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs text-slate-600">
                <span>p99 Latency (ms) · &lt; 1200</span>
                <input
                  type="number"
                  value={simP99}
                  onChange={(e) => setSimP99(Number(e.target.value) || 0)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs text-slate-600">
                <span>Error Rate (%) · &lt; 0.1</span>
                <input
                  type="number"
                  step="0.01"
                  value={simErrPct}
                  onChange={(e) => setSimErrPct(Number(e.target.value) || 0)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums text-slate-900"
                />
              </label>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-md border border-slate-200 p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Prometheus Alert Rules</h3>
              <p dir="ltr" className="font-mono text-xs text-slate-500">
                /infra/prometheus/alerts.yml
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc ps-4">
                <li>ExamApiHighLatencyP95 — critical if p95 &gt; 500 ms for 3m</li>
                <li>ExamApiHighErrorRate — critical if 5xx &gt; 0.1% for 2m</li>
                <li>PgBouncerPoolSaturation — warning if waiting clients &gt; 5</li>
                <li>AiProviderDegraded — info only (exams continue unaffected)</li>
              </ul>
            </div>

            <div className="rounded-md border border-slate-200 p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Grafana &amp; Backups</h3>
              <p dir="ltr" className="font-mono text-xs text-slate-500">
                /infra/grafana/lexicon-assess-dashboard.json
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700 list-disc ps-4">
                <li>Panels: p95 latency, 5xx rate, autosave req/s, PgBouncer pool, AI outcomes</li>
                <li>Backup script: /infra/scripts/backup_wal_restore_check.sh (custom dump + SHA-256)</li>
                <li>Scale-out guide: /docs/phase-7/DEPLOYMENT_GUIDE.md (500 → 10,000+ takers)</li>
              </ul>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
