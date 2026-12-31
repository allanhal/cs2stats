import assert from "node:assert/strict";
import { DemoUnavailableError } from "../lib/demo-intake";
import { isExpired, nextReady, recordFailure } from "../lib/gc-retry";

const now = Date.parse("2026-12-31T12:00:00Z");
const hour = 3_600_000;
const ago = (hours: number) => new Date(now - hours * hour).toISOString();

assert.equal(isExpired(new DemoUnavailableError(403), ago(24 * 10), now), true);
assert.equal(isExpired(new DemoUnavailableError(403), ago(2), now), false, "partida recente: tenta de novo");
assert.equal(isExpired(new DemoUnavailableError(503), ago(24 * 10), now), false, "erro temporario");
assert.equal(isExpired(new Error("parser"), ago(24 * 10), now), false);

const queue = [{ id: "nova" }, { id: "antiga" }];
const first = recordFailure(undefined, "x", now);
assert.equal(first.attempts, 1);
assert.equal(nextReady(queue, {}, now)?.id, "nova");
assert.equal(nextReady(queue, { nova: first }, now)?.id, "antiga", "falha nao trava a fila");
assert.equal(nextReady(queue, { nova: first, antiga: first }, now), undefined);
assert.equal(nextReady(queue, { nova: first }, now + hour)?.id, "nova");
const second = recordFailure(first, "x", now);
assert.equal(nextReady([queue[0]], { nova: second }, now + hour), undefined);
assert.equal(nextReady([queue[0]], { nova: { ...second, attempts: 40 } }, now + 24 * hour)?.id, "nova");
assert.equal(nextReady([queue[0]], { nova: { at: ago(0), error: "estado antigo" } }, now)?.id, "nova");
console.log("gc-retry: ok");
