import { createHash } from 'node:crypto';

/**
 * Deterministic SHA-256 hash of canonical JSON payload + prompt version
 * used to skip redundant LLM calls when inputs have not changed.
 */
export function hashCanonicalPayload(payload: unknown, promptVersion = 'v1'): string {
  const canonical = stableStringify(payload);
  return createHash('sha256').update(`${promptVersion}:${canonical}`).digest('hex');
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}
