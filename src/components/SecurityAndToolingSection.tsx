import {
  CI_STAGES,
  ESLINT_SNIPPET,
  HONESTY_DISCLOSURES,
  MONOREPO_TREE,
  STRIDE_THREATS,
} from '../data/blueprintData';

interface SecurityAndToolingProps {
  readonly mode: 'security' | 'tooling';
}

export function SecurityAndToolingSection({ mode }: SecurityAndToolingProps) {
  if (mode === 'security') {
    return (
      <div className="space-y-10">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            STRIDE Threat Model &amp; Honesty Disclosures
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">
            Defense-in-depth controls spanning Nginx edge, browser CSP/Trusted Types, strict Zod
            validation, least-privilege PostgreSQL roles, RLS isolation, and append-only hash-chained
            auditing.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">STRIDE Matrix</h2>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-start whitespace-nowrap">Category</th>
                  <th className="px-4 py-2.5 text-start whitespace-nowrap">Threat</th>
                  <th className="px-4 py-2.5 text-start">Mitigation</th>
                  <th className="px-4 py-2.5 text-start whitespace-nowrap">Residual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {STRIDE_THREATS.map((row) => (
                  <tr key={`${row.category}-${row.threat}`}>
                    <td className="px-4 py-2.5 text-xs font-semibold text-blue-800 whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-900 whitespace-nowrap">
                      {row.threat}
                    </td>
                    <td className="px-4 py-2.5 text-xs leading-relaxed text-slate-600">
                      {row.mitigation}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {row.residual}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">
            Browser Feasibility &amp; Honesty Clause (§13)
          </h2>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-start whitespace-nowrap">Area</th>
                  <th className="px-4 py-2.5 text-start whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-start">Technical Reality</th>
                  <th className="px-4 py-2.5 text-start">Honest Alternative</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {HONESTY_DISCLOSURES.map((row) => (
                  <tr key={row.area}>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-900 whitespace-nowrap">
                      {row.area}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-amber-700 whitespace-nowrap">
                      {row.feasibility}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{row.reality}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">{row.alternative}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Monorepo Structure, Coding Conventions &amp; CI Pipeline
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          Full Phase 0 markdown deliverables also reside in <code>/docs/phase-0/</code> inside the
          workspace repository.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Monorepo Folder Tree</h2>
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100"
          >
            {MONOREPO_TREE}
          </pre>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Strict ESLint Baseline</h2>
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100"
          >
            {ESLINT_SNIPPET}
          </pre>
          <p className="pt-2 text-xs text-slate-600">
            Coverage gates: <strong>≥ 90%</strong> line/branch for domain logic (grading,
            repetition, risk scoring, timer, link hashing); <strong>≥ 80%</strong> overall.
          </p>
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">GitHub Actions CI Stages</h2>
        <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
          {CI_STAGES.map((item) => (
            <div key={item.stage} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-baseline sm:gap-6">
              <span className="font-mono text-xs font-semibold text-blue-800 sm:w-56 shrink-0">
                {item.stage}
              </span>
              <span className="text-xs text-slate-600">{item.detail}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
