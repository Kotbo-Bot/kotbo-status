/** Vérifie les services une fois et met à jour le fichier de données. Usage : bun monitor/check.ts <status.json> */
import { applyProbes, duration, HEALTH_URL, readHealth, SERVICES, type Probes, type ServiceId, type Status } from '../src/status.ts';

const DASHBOARD_URL = 'https://dash.kotbo.fr';
const NAMES: Record<ServiceId, string> = {
  bot: 'Bot Discord', dashboard: 'Dashboard', api: 'API', database: 'Base de données', redis: 'Redis',
};

async function get(url: string) {
  const start = performance.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'kotbo-status' } });
    const body = await response.text();
    return { ok: response.ok, body, ms: Math.round(performance.now() - start) };
  } catch {
    return { ok: false, body: '', ms: undefined };
  }
}

function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

async function probe(): Promise<Probes> {
  const [health, dashboard] = await Promise.all([get(HEALTH_URL), get(DASHBOARD_URL)]);
  const { api, bot, database, redis } = readHealth(parse(health.body));
  return {
    bot: { up: bot },
    dashboard: { up: dashboard.ok, ms: dashboard.ms },
    api: { up: api, ms: health.ms },
    database: { up: database },
    redis: { up: redis },
  };
}

async function notify(status: Status, changed: ServiceId[]) {
  const webhook = process.env.DISCORD_WEBHOOK_URL;
  if (!webhook || !changed.length) return;
  const embeds = changed.map((id) => {
    const { up } = status.services[id];
    const incident = status.incidents.find(({ service }) => service === id);
    return {
      title: up ? `${NAMES[id]} : de nouveau en ligne` : `${NAMES[id]} : en panne`,
      description: up && incident?.end ? `Panne de ${duration(incident.start, incident.end)}.` : undefined,
      url: 'https://status.kotbo.fr',
      color: up ? 0x1f8f4e : 0xb91c1c,
    };
  });
  try {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.log(`::warning::Discord a répondu ${response.status}`);
  } catch {
    console.log('::warning::Notification Discord impossible');
  }
}

const file = process.argv[2];
if (!file) throw new Error('Usage : bun monitor/check.ts <status.json>');
// Un fichier absent ou illisible arrête tout ici : l'historique n'est jamais réécrit à vide.
const status: Status = await Bun.file(file).json();

let probes = await probe();
// Deux nouveaux essais avant d'annoncer une panne : une coupure de quelques secondes n'en est pas une.
for (let retry = 0; retry < 2 && SERVICES.some((id) => !probes[id].up); retry++) {
  await Bun.sleep(15_000);
  probes = await probe();
}

const changed = applyProbes(status, probes, Date.now());
await Bun.write(file, JSON.stringify(status));
console.log(SERVICES.map((id) => `${id}: ${probes[id].up ? 'up' : 'down'}`).join(', '));
await notify(status, changed);
