/** Modèle partagé par le moniteur (Bun) et la page (navigateur). Toutes les dates sont en UTC. */

export const SERVICES = ['bot', 'dashboard', 'api', 'database', 'redis'] as const;
export type ServiceId = (typeof SERVICES)[number];

/** `down` : minutes de panne. `ms` : temps de réponse moyen sur `n` mesures. Un jour absent n'a pas été surveillé. */
export interface Day { down: number; ms: number; n: number }
export interface Service { up: boolean; days: Record<string, Day> }
/** `issue` : numéro de l'issue GitHub où l'équipe commente la panne. */
export interface Incident { service: ServiceId; start: string; end: string | null; issue?: number }
export interface Status {
  checkedAt: string;
  services: Record<ServiceId, Service>;
  incidents: Incident[];
}
export type Probes = Record<ServiceId, { up: boolean; ms?: number }>;

export const HEALTH_URL = 'https://api.kotbo.fr/health';
export const WINDOW_DAYS = 90;
export const MINUTE = 60_000;
const DAY = 1440 * MINUTE;

export const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Les `count` derniers jours, du plus ancien à aujourd'hui. */
export const lastDays = (now: number, count = WINDOW_DAYS) =>
  Array.from({ length: count }, (_, i) => dayKey(now - (count - 1 - i) * DAY));

/**
 * `/health` répond 503 dès qu'un composant tombe, mais détaille toujours chacun :
 * l'API est en ligne tant qu'elle donne ce détail. Sans réponse, tout ce qu'elle porte est en panne.
 */
export function readHealth(body: unknown) {
  const components = (body as { components?: Record<string, { status?: string }> } | null)?.components;
  const up = (name: string) => components?.[name]?.status === 'up';
  return { api: !!components, bot: up('discord'), database: up('database'), redis: up('redis') };
}

function dayOf(service: Service, key: string): Day {
  return (service.days[key] ??= { down: 0, ms: 0, n: 0 });
}

/** Met `status` à jour avec une vérification, et renvoie les services qui ont changé d'état. */
export function applyProbes(status: Status, probes: Probes, now: number): ServiceId[] {
  const changed: ServiceId[] = [];
  const at = new Date(now).toISOString();
  const oldest = lastDays(now)[0]!;

  for (const id of SERVICES) {
    const service = status.services[id];
    const { up, ms } = probes[id];

    if (!service.up) {
      for (let from = Date.parse(status.checkedAt); from < now; ) {
        const to = Math.min(now, (Math.floor(from / DAY) + 1) * DAY);
        const past = dayOf(service, dayKey(from));
        past.down = Math.round((past.down + (to - from) / MINUTE) * 10) / 10;
        from = to;
      }
    }

    const day = dayOf(service, dayKey(now));
    if (up && ms !== undefined) {
      day.ms = Math.round((day.ms * day.n + ms) / (day.n + 1));
      day.n += 1;
    }

    if (up !== service.up) {
      changed.push(id);
      service.up = up;
      if (up) {
        const open = status.incidents.find((incident) => incident.service === id && !incident.end);
        if (open) open.end = at;
      } else {
        status.incidents.unshift({ service: id, start: at, end: null });
      }
    }

    for (const key of Object.keys(service.days)) if (key < oldest) delete service.days[key];
  }

  status.checkedAt = at;
  return changed;
}

/** Disponibilité en % et nombre de jours surveillés. Arrondie vers le bas : 99,999 ne s'affiche pas 100. */
export function uptime(status: Status, id: ServiceId, now: number): { percent: number; days: number } {
  const { days } = status.services[id];
  const measured = lastDays(now).filter((key) => days[key]);
  const down = measured.reduce((sum, key) => sum + days[key]!.down, 0);
  const total = measured.reduce((sum, key) => sum + Math.min(DAY, now - Date.parse(key)) / MINUTE, 0);
  const percent = total ? Math.max(0, Math.floor((1 - down / total) * 10_000) / 100) : 100;
  return { percent, days: measured.length };
}

export interface Outage {
  services: ServiceId[];
  start: string;
  end: string | null;
  issues: number[];
  incidents: Incident[];
}

/** Des services tombés à moins de dix minutes d'écart forment une seule panne. Plus récente d'abord. */
export function groupIncidents(incidents: Incident[]): Outage[] {
  const outages: Outage[] = [];
  for (const incident of incidents.toSorted((a, b) => a.start.localeCompare(b.start))) {
    const { service, start, end, issue } = incident;
    let outage = outages.at(-1);
    if (outage && Date.parse(start) - Date.parse(outage.start) < 10 * MINUTE) {
      outage.end = outage.end && end ? (outage.end > end ? outage.end : end) : null;
    } else {
      outage = { services: [], start, end, issues: [], incidents: [] };
      outages.push(outage);
    }
    if (!outage.services.includes(service)) outage.services.push(service);
    if (issue && !outage.issues.includes(issue)) outage.issues.push(issue);
    outage.incidents.push(incident);
  }
  return outages.reverse();
}

/** Pannes qui ont touché ce service ce jour-là. */
export const outagesOn = (outages: Outage[], id: ServiceId, key: string) =>
  outages.filter(({ incidents }) =>
    incidents.some(({ service, start, end }) => service === id && start.slice(0, 10) <= key && (!end || end.slice(0, 10) >= key)));

export function duration(from: string, to: string): string {
  const total = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / MINUTE));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(' ');
}
