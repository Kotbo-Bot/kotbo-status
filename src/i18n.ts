import type { ServiceId } from './status.ts';

/** Langue de l'adresse (`?lang=`), sinon le dernier choix, sinon celle du navigateur. */
function requestedLanguage(): string {
  const chosen = new URLSearchParams(location.search).get('lang');
  try {
    if (chosen) localStorage.setItem('lang', chosen);
    return chosen ?? localStorage.getItem('lang') ?? navigator.language;
  } catch {
    return chosen ?? navigator.language;
  }
}

export const lang: 'fr' | 'en' = requestedLanguage().toLowerCase().startsWith('fr') ? 'fr' : 'en';

const fr = {
  title: 'État des services Kotbo',
  names: { bot: 'Bot Discord', dashboard: 'Dashboard', api: 'API', database: 'Base de données', redis: 'Redis' } as Record<ServiceId, string>,
  allUp: 'Tous les services fonctionnent',
  down: (names: string, many: boolean) => `${names} ${many ? 'ne répondent pas' : 'ne répond pas'}`,
  live: "Vérifié à l'instant",
  checked: (ago: string) => `Vérifié ${ago}`,
  loading: 'Vérification en cours',
  failed: "Impossible de récupérer l'état des services.",
  retry: 'Réessayer',
  services: 'Services',
  up: 'En ligne',
  outage: 'En panne',
  uptime: (value: string, days: number) => `${value} sur ${days} jours mesurés`,
  dayUp: 'aucune panne',
  dayDown: (length: string) => `${length} de panne`,
  noData: 'pas de mesure',
  response: 'Temps de réponse',
  days: (count: number) => `${count} jours`,
  /** Textes de la carte Analytics v3 : le français est déjà celui de Kotbo UI. */
  analytics: {} as Record<string, () => string>,
  daysAgo: (count: number) => `Il y a ${count} jours`,
  today: "Aujourd'hui",
  incidents: 'Pannes',
  noIncident: 'Aucune panne enregistrée.',
  ongoing: 'en cours',
  details: 'Voir ce qui se passe',
  since: (start: string) => `depuis le ${start}`,
  messagesLoading: 'Chargement des messages',
  messagesFailed: 'Messages indisponibles pour le moment. Tu peux les lire sur GitHub.',
  issue: (number: number) => `Issue #${number} sur GitHub`,
  close: 'Fermer',
  language: 'Langue',
  subscribe: 'Être prévenu sur Discord',
  active: 'En cours',
  resolved: 'Résolue',
  detected: 'Panne détectée',
  restored: 'Service rétabli',
  stillDown: 'Toujours en panne',
  team: "L'équipe Kotbo",
  website: 'Site',
  support: 'Aide sur Discord',
};

const en: typeof fr = {
  title: 'Kotbo service status',
  names: { bot: 'Discord bot', dashboard: 'Dashboard', api: 'API', database: 'Database', redis: 'Redis' },
  allUp: 'All services are working',
  down: (names, many) => `${names} ${many ? 'are' : 'is'} down`,
  live: 'Checked just now',
  checked: (ago) => `Checked ${ago}`,
  loading: 'Checking services',
  failed: 'Could not load service status.',
  retry: 'Try again',
  services: 'Services',
  up: 'Online',
  outage: 'Down',
  uptime: (value, days) => `${value} over ${days} measured days`,
  dayUp: 'no outage',
  dayDown: (length) => `down for ${length}`,
  noData: 'no data',
  response: 'Response time',
  days: (count) => `${count} days`,
  analytics: {
    anx_metrics_label: () => 'Key metrics',
    anx_view_label: () => 'Display mode',
    anx_view_line: () => 'Line',
    anx_view_bar: () => 'Bars',
    anx_view_table: () => 'Table',
    anx_opt_smooth: () => 'Smoothing',
    anx_series_smoothed: () => 'Moving average',
    anx_table_period: () => 'Period',
    anx_fact_average: () => 'Average',
    anx_fact_peak: () => 'Peak',
    anx_fact_min: () => 'Minimum',
    anx_fact_trend: () => 'Trend',
    anx_trend_vs_start: () => 'vs start',
    anx_delta_new: () => 'new',
    anx_chart_caption: () => 'Chart data',
    anx_chart_label_col: () => 'Date',
  },
  daysAgo: (count) => `${count} days ago`,
  today: 'Today',
  incidents: 'Outages',
  noIncident: 'No outage recorded.',
  ongoing: 'ongoing',
  details: "See what's going on",
  since: (start) => `since ${start}`,
  messagesLoading: 'Loading updates',
  messagesFailed: 'Updates are unavailable right now. You can read them on GitHub.',
  issue: (number) => `Issue #${number} on GitHub`,
  close: 'Close',
  language: 'Language',
  subscribe: 'Get updates on Discord',
  active: 'Ongoing',
  resolved: 'Resolved',
  detected: 'Outage detected',
  restored: 'Service restored',
  stillDown: 'Still down',
  team: 'Kotbo team',
  website: 'Website',
  support: 'Help on Discord',
};

export const t = { fr, en }[lang];

const relative = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
export function ago(minutes: number): string {
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 1440) return relative.format(-Math.round(minutes / 60), 'hour');
  return relative.format(-Math.round(minutes / 1440), 'day');
}

export const list = (items: string[]) => new Intl.ListFormat(lang).format(items);
export const percent = (value: number) =>
  new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 2 }).format(value / 100);
const dateTimeFormat = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeStyle: 'short' });
export const dateTime = (iso: string) => dateTimeFormat.format(new Date(iso));
export const period = (start: string, end: string) => dateTimeFormat.formatRange(new Date(start), new Date(end));
export const dayLabel = (key: string) =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(key));
