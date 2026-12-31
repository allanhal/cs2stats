import { DemoUnavailableError } from "./demo-intake";

export interface Failure {
  at: string;
  error: string;
  attempts?: number;
}

const HOUR_MS = 60 * 60 * 1000;
const EXPIRED_AFTER_MS = 3 * 24 * HOUR_MS;
const GONE_STATUSES = new Set([403, 404, 410]);

// Uma partida recente pode ainda não ter a demo publicada; só desiste das antigas.
export function isExpired(error: unknown, playedAt: string, now = Date.now()): boolean {
  return (
    error instanceof DemoUnavailableError &&
    GONE_STATUSES.has(error.status) &&
    now - Date.parse(playedAt) > EXPIRED_AFTER_MS
  );
}

export function recordFailure(previous: Failure | undefined, error: string, now = Date.now()): Failure {
  return { at: new Date(now).toISOString(), error, attempts: (previous?.attempts ?? 0) + 1 };
}

// Espera 1h, 2h, 4h... até 24h, para uma partida com falha não travar as outras.
function isReady(failure: Failure | undefined, now: number): boolean {
  if (!failure?.attempts) return true;
  const wait = Math.min(24, 2 ** (failure.attempts - 1)) * HOUR_MS;
  return now - Date.parse(failure.at) >= wait;
}

export function nextReady<T extends { id: string }>(
  queue: T[],
  failed: Record<string, Failure>,
  now = Date.now(),
): T | undefined {
  return queue.find((match) => isReady(failed[match.id], now));
}
