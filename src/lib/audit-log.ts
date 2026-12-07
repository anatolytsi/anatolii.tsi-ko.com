/** Security-relevant events as one JSON line on stdout (collected by `docker logs`). Never pass secrets or bodies. */
export type AuditEvent = 'login' | 'login-throttled' | 'admin-write' | 'admin-delete' | 'upload' | 'export-render';

const clean = (value: unknown): unknown =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '?').slice(0, 200) : value;

export const auditLog = (event: AuditEvent, fields: Record<string, string | number | boolean | null | undefined> = {}) => {
  const entry: Record<string, unknown> = { ts: new Date().toISOString(), audit: event };
  for (const [key, value] of Object.entries(fields)) entry[key] = clean(value);
  console.log(JSON.stringify(entry));
};
