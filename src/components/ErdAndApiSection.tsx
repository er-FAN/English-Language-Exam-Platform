import { useMemo, useState } from 'react';
import { API_ENDPOINTS, ERD_TABLES, type ApiSurface } from '../data/blueprintData';
import type { CopyBundle } from '../data/i18n';

interface ErdAndApiProps {
  readonly mode: 'erd' | 'api';
  readonly copy: CopyBundle;
}

const RLS_SQL = `-- Key-free projection: role_exam_api NEVER reads question_versions.answer_key
CREATE VIEW v_questions_student_safe AS
SELECT q.id, q.type_key, q.passage_id, q.skill, q.cefr_level,
       qv.id AS version_id, qv.prompt_payload, qv.max_score
FROM questions q
JOIN question_versions qv ON qv.id = q.current_version_id
WHERE q.status = 'approved';

ALTER TABLE attempts ENABLE ROW LEVEL SECURITY;
CREATE POLICY attempts_student_isolation ON attempts
  FOR ALL TO role_exam_api
  USING (student_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);`;

export function ErdAndApiSection({ mode, copy }: ErdAndApiProps) {
  const [query, setQuery] = useState('');
  const [surface, setSurface] = useState<'all' | ApiSurface>('all');

  const filteredTables = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ERD_TABLES;
    return ERD_TABLES.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.domain.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q),
    );
  }, [query]);

  const filteredEndpoints = useMemo(() => {
    const q = query.trim().toLowerCase();
    return API_ENDPOINTS.filter((ep) => {
      if (surface !== 'all' && ep.surface !== surface) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.auth.toLowerCase().includes(q)
      );
    });
  }, [query, surface]);

  if (mode === 'erd') {
    return (
      <div className="space-y-8">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Entity-Relationship Model &amp; PostgreSQL Isolation
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">
            30+ normalized relational tables behind PgBouncer (transaction mode) with monthly range
            partitioning for telemetry and responses, Row-Level Security, and a key-free student
            view.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label="Filter ERD tables"
            className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {filteredTables.length} groups shown
          </span>
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Table(s)</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Module</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">Partitioning</th>
                <th className="px-4 py-2.5 text-start whitespace-nowrap">RLS / Isolation</th>
                <th className="px-4 py-2.5 text-start">Key Columns &amp; Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredTables.map((t) => (
                <tr key={t.name} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                    {t.name}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-blue-800 whitespace-nowrap">
                    {t.domain}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {t.partitioning}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{t.rls}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div className="font-mono text-[11px] text-slate-500">
                      {t.keyColumns.join(' · ')}
                    </div>
                    <div className="mt-0.5 text-slate-700">{t.notes}</div>
                  </td>
                </tr>
              ))}
              {filteredTables.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    No tables match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Key-Free Projection &amp; RLS Policy Sketch (Transaction-Local)
          </h2>
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100"
          >
            {RLS_SQL}
          </pre>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          API Surface Matrix
        </h1>
        <p className="max-w-3xl text-sm text-slate-600">
          Shared Zod schemas validate every boundary and generate OpenAPI 3.1 contracts. Exam,
          Admin, and Telemetry Ingest run as separate processes with isolated cookies and DB roles.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
          {(
            [
              { id: 'all', label: copy.allSurfaces },
              { id: 'exam', label: 'Exam API' },
              { id: 'ingest', label: 'Telemetry Ingest' },
              { id: 'admin', label: 'Admin API' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSurface(item.id)}
              className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                surface === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={copy.searchPlaceholder}
          aria-label="Filter API endpoints"
          className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
            <tr>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Surface</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Method &amp; Path</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Auth / Role</th>
              <th className="px-4 py-2.5 text-start whitespace-nowrap">Rate Limit</th>
              <th className="px-4 py-2.5 text-start">Purpose</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredEndpoints.map((ep) => (
              <tr key={`${ep.method}-${ep.path}`} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap uppercase">
                  {ep.surface}
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-slate-900 whitespace-nowrap" dir="ltr">
                  <span className="font-semibold text-blue-700 me-2">{ep.method}</span>
                  {ep.path}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">{ep.auth}</td>
                <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                  {ep.rateLimit}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">{ep.summary}</td>
              </tr>
            ))}
            {filteredEndpoints.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                  No endpoints match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
