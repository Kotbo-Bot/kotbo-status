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

async function github(path: string, method: string, body: object): Promise<{ number: number }> {
  const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`GitHub a répondu ${response.status}`);
  return response.json();
}

/** Ouvre une issue pour les pannes qui n'en ont pas, ferme celles dont tous les services sont revenus. */
async function trackIssues(status: Status, changed: ServiceId[]) {
  if (!process.env.GITHUB_TOKEN) return;
  try {
    const fresh = status.incidents.filter((incident) => !incident.end && !incident.issue);
    if (fresh.length) {
      const names = fresh.map(({ service }) => NAMES[service]).join(', ');
      const { number } = await github('issues', 'POST', {
        title: `Panne : ${names}`,
        body: `Panne détectée automatiquement sur : ${names}.\n\nLes commentaires de l'équipe s'affichent sur https://status.kotbo.fr.`,
        labels: ['status'],
      });
      for (const incident of fresh) incident.issue = number;
    }

    const back = status.incidents.filter(({ service, end, issue }) => issue && end === status.checkedAt && changed.includes(service));
    for (const issue of new Set(back.map((incident) => incident.issue!))) {
      const incidents = status.incidents.filter((incident) => incident.issue === issue);
      if (incidents.some(({ end }) => !end)) continue;
      const start = incidents.map((incident) => incident.start).sort()[0]!;
      await github(`issues/${issue}/comments`, 'POST', { body: `Rétabli après ${duration(start, status.checkedAt)}.` });
      await github(`issues/${issue}`, 'PATCH', { state: 'closed' });
    }
  } catch (error) {
    console.log(`::warning::Issue GitHub non mise à jour (${error})`);
  }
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
await trackIssues(status, changed);
await Bun.write(file, JSON.stringify(status));
console.log(SERVICES.map((id) => `${id}: ${probes[id].up ? 'up' : 'down'}`).join(', '));
await notify(status, changed);
