import { DELIVERY_PHASES, HONESTY_DISCLOSURES } from '../data/blueprintData';
import type { CopyBundle, Locale, NavSectionId } from '../data/i18n';

interface OverviewSectionProps {
  readonly locale: Locale;
  readonly copy: CopyBundle;
  readonly onNavigate: (section: NavSectionId) => void;
}

const KEY_SPECS = [
  { labelEn: 'Target Load', labelFa: 'ظرفیت هدف', value: '500–800', note: '4 vCPU · 8 GB NVMe' },
  { labelEn: 'Req / 60m Exam', labelFa: 'درخواست هر ۶۰ دقیقه', value: '≤ 130', note: '30–60s jittered sync' },
  { labelEn: 'Bundle (Brotli)', labelFa: 'بسته آزمون', value: '0.3–2 MB', note: 'Pre-cached T-30 min' },
  { labelEn: 'Estimated p95', labelFa: 'تأخیر هدف p95', value: '< 500 ms', note: 'Pending k6 Phase 7' },
] as const;

const ASSUMPTIONS = [
  'Self-hosted Linux host running Docker Compose with DNS records for exam, admin, and media subdomains.',
  'Admin and grader accounts enforce Argon2id password hashing plus mandatory 2FA (TOTP or Passkey).',
  'Default server-side submit grace period is 30 seconds after server deadline_at (configurable per exam).',
  'Hot telemetry and response partitions stay in PostgreSQL for 6 months, then archive encrypted to MinIO.',
  'AI agent layer uses a swappable adapter supporting both cloud APIs and self-hosted OpenAI-compatible models.',
  'Production builds self-host Vazirmatn and Plus Jakarta Sans WOFF2 files with zero external CDN dependency.',
] as const;

export function OverviewSection({ locale, copy, onNavigate }: OverviewSectionProps) {
  return (
    <div className="space-y-12">
      <section className="space-y-6">
        <p className="text-xs font-medium text-blue-700">{copy.phaseKicker}</p>
        <h1 className="max-w-3xl text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          {copy.heroTitle}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-slate-600">{copy.heroSubtitle}</p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('architecture')}
            className="whitespace-nowrap rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {locale === 'fa' ? 'مشاهده نمودارهای معماری' : 'Inspect Diagrams'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('risk')}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {locale === 'fa' ? 'آزمایشگاه امتیاز ریسک' : 'Try Risk Scoring Lab'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('repetition')}
            className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {locale === 'fa' ? 'شبیه‌ساز کنترل تکرار' : 'Try Constraint Shuffle'}
          </button>
        </div>
      </section>

      <section
        aria-label="Key architecture targets"
        className="grid grid-cols-2 gap-6 border-y border-slate-200 py-6 lg:grid-cols-4"
      >
        {KEY_SPECS.map((item) => (
          <div key={item.labelEn} className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {locale === 'fa' ? item.labelFa : item.labelEn}
            </p>
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {item.value}
            </p>
            <p className="text-xs text-slate-500">{item.note}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">{copy.decisionTitle}</h2>
        <p className="max-w-4xl text-sm leading-7 text-slate-600">{copy.decisionBody}</p>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">{copy.roadmapTitle}</h2>
          <p className="text-xs font-medium text-amber-700">{copy.awaitingContinue}</p>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Phase</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Deliverable</th>
                <th className="px-4 py-2.5 text-start">Scope</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {DELIVERY_PHASES.map((row) => (
                <tr key={row.phase} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-medium tabular-nums text-slate-900 whitespace-nowrap">
                    {row.phase}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                    {locale === 'fa' ? row.titleFa : row.titleEn}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.scope}</td>
                  <td
                    className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${
                      row.status === 'ready' ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {row.status === 'ready' ? 'Delivered · Review' : 'Queued'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">{copy.assumptionsTitle}</h2>
          <ol className="space-y-2.5 text-sm leading-relaxed text-slate-600 list-decimal ps-5">
            {ASSUMPTIONS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">{copy.honestyTitle}</h2>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {HONESTY_DISCLOSURES.slice(0, 4).map((item) => (
              <div key={item.area} className="py-3 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{item.area}</p>
                  <span className="text-xs font-medium text-amber-700 whitespace-nowrap">
                    {item.feasibility}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{item.alternative}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
