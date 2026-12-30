import { expect, test } from 'bun:test';
import { applyProbes, duration, groupIncidents, readHealth, SERVICES, uptime, type Probes, type Status } from './status.ts';

const at = (iso: string) => Date.parse(iso);
const blank = (): Status => ({
  checkedAt: '2026-12-10T23:40:00.000Z',
  services: Object.fromEntries(SERVICES.map((id) => [id, { up: true, days: {} }])) as Status['services'],
  incidents: [],
});
const probes = (down: string[] = [], ms?: number) =>
  Object.fromEntries(SERVICES.map((id) => [id, { up: !down.includes(id), ms }])) as Probes;

test('une panne à cheval sur minuit est répartie sur les deux jours', () => {
  const status = blank();
  expect(applyProbes(status, probes(['redis']), at('2026-12-10T23:50:00Z'))).toEqual(['redis']);
  expect(applyProbes(status, probes(['redis']), at('2026-12-10T23:55:00Z'))).toEqual([]);
  expect(applyProbes(status, probes(), at('2026-12-11T00:20:00Z'))).toEqual(['redis']);

  expect(status.services.redis.days['2026-12-10']!.down).toBe(10);
  expect(status.services.redis.days['2026-12-11']!.down).toBe(20);
  expect(status.incidents).toEqual([
    { service: 'redis', start: '2026-12-10T23:50:00.000Z', end: '2026-12-11T00:20:00.000Z' },
  ]);
  expect(status.services.bot.days['2026-12-11']!.down).toBe(0);
  expect(uptime(status, 'bot', at('2026-12-11T00:20:00Z'))).toBe(100);
  expect(uptime(status, 'redis', at('2026-12-11T00:20:00Z'))).toBeLessThan(100);
});

test('le temps de réponse est moyenné et les vieux jours sont purgés', () => {
  const status = blank();
  status.services.api.days['2026-01-01'] = { down: 5, ms: 0, n: 0 };
  applyProbes(status, probes([], 100), at('2026-12-11T10:00:00Z'));
  applyProbes(status, probes([], 300), at('2026-12-11T10:05:00Z'));
  expect(status.services.api.days).toEqual({ '2026-12-11': { down: 0, ms: 200, n: 2 } });
});

test("une panne de Redis ne fait pas tomber l'API", () => {
  const up = { status: 'up' };
  expect(readHealth({ components: { discord: up, database: up, redis: { status: 'down' } } })).toEqual({
    api: true, bot: true, database: true, redis: false,
  });
  expect(readHealth(null)).toEqual({ api: false, bot: false, database: false, redis: false });
});

test('les incidents simultanés sont regroupés, ouverts tant que l’un l’est', () => {
  const [recent, old] = groupIncidents([
    { service: 'api', start: '2026-12-02T10:00:00Z', end: null },
    { service: 'redis', start: '2026-12-02T10:01:00Z', end: '2026-12-02T10:30:00Z' },
    { service: 'bot', start: '2026-12-01T10:00:00Z', end: '2026-12-01T11:05:00Z' },
  ]);
  expect(recent).toEqual({ services: ['api', 'redis'], start: '2026-12-02T10:00:00Z', end: null });
  expect(duration(old!.start, old!.end!)).toBe('1 h 5 min');
});
