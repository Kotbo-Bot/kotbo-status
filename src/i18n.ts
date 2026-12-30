import type { ServiceId } from './status.ts';

const requested = new URLSearchParams(location.search).get('lang') ?? navigator.language;
export const lang: 'fr' | 'en' = requested.toLowerCase().startsWith('fr') ? 'fr' : 'en';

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
  servicesHelp: 'Une barre par jour, sur 90 jours. En gris, aucune mesure.',
  up: 'En ligne',
  outage: 'En panne',
  uptime: (value: string) => `${value} sur 90 jours`,
  dayUp: 'aucune panne',
  dayDown: (length: string) => `${length} de panne`,
  noData: 'pas de mesure',
  response: 'Temps de réponse',
  responseHelp: 'Moyenne par jour, sur 30 jours.',
  incidents: 'Pannes passées',
  noIncident: 'Aucune panne enregistrée.',
  ongoing: 'en cours',
  website: 'Site',
  support: 'Aide sur Discord',
  other: { label: 'English', href: '?lang=en', lang: 'en' },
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
  servicesHelp: 'One bar per day, over 90 days. Gray means no data.',
  up: 'Online',
  outage: 'Down',
  uptime: (value) => `${value} over 90 days`,
  dayUp: 'no outage',
  dayDown: (length) => `down for ${length}`,
  noData: 'no data',
  response: 'Response time',
  responseHelp: 'Daily average, over 30 days.',
  incidents: 'Past outages',
  noIncident: 'No outage recorded.',
  ongoing: 'ongoing',
  website: 'Website',
  support: 'Help on Discord',
  other: { label: 'Français', href: '?lang=fr', lang: 'fr' },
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
export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso));
export const dayLabel = (key: string) =>
  new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(key));
