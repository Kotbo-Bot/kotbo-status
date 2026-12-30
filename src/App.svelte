<script lang="ts">
  import { KotboMark, tooltips } from '@kotbo/ui';
  import { Sparkline } from '@kotbo/ui/analytics';
  import { onMount } from 'svelte';
  import { messages, type Comment } from './comments.ts';
  import { ago, dateTime, dayLabel, lang, list, percent, t } from './i18n.ts';
  import {
    duration, groupIncidents, HEALTH_URL, lastDays, MINUTE, outagesOn, readHealth, SERVICES, uptime,
    type Day, type Outage, type ServiceId, type Status,
  } from './status.ts';

  const DATA_URL = 'https://raw.githubusercontent.com/Kotbo-Bot/kotbo-status/data/status.json';
  const MEASURED = ['dashboard', 'api'] as const;
  const HISTORY_DAYS = 15;

  let status = $state.raw<Status>();
  let live = $state.raw<Partial<Record<ServiceId, boolean>>>();
  let failed = $state(false);
  let selected = $state.raw<{ title: string; outages: Outage[] }>();
  let now = $state(Date.now());
  let fullHistory = $state(false);

  const isUp = (id: ServiceId) => live?.[id] ?? status!.services[id].up;
  const down = $derived(status ? SERVICES.filter((id) => !isUp(id)) : []);
  const outages = $derived(status ? groupIncidents(status.incidents) : []);
  const ongoing = $derived(outages.filter((outage) => !outage.end));
  const names = (ids: readonly ServiceId[]) => list(ids.map((id) => t.names[id]));

  /** Jour du visiteur, au format AAAA-MM-JJ. */
  const localDay = (time: string | number) => new Date(time).toLocaleDateString('sv');
  /** Les quinze derniers jours, calmes compris ; l'historique complet ne montre que les jours à incident. */
  const history = $derived.by(() => {
    const keys = fullHistory
      ? [...new Set(outages.map((outage) => localDay(outage.start)))]
      : Array.from({ length: HISTORY_DAYS }, (_, i) => localDay(now - i * 1440 * MINUTE));
    return keys.map((key) => ({ key, outages: outages.filter((outage) => localDay(outage.start) === key) }));
  });

  /** Le fil d'une panne, du plus récent au plus ancien. */
  function updates({ services, start, end }: Outage, comments: Comment[]) {
    return [
      { label: t.detected, text: t.detectedText(names(services)), at: start },
      ...comments.map((comment) => ({ label: t.update, text: comment.body.trim(), at: comment.created_at })),
      ...(end ? [{ label: t.resolved, text: t.restoredText(duration(start, end)), at: end }] : []),
    ].toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  const getJson = (url: string) =>
    fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(10_000) }).then((response) => response.json());

  async function refresh() {
    // Un échec du direct peut venir du réseau du visiteur : on garde alors l'avis du moniteur.
    const [data, health] = await Promise.allSettled([getJson(DATA_URL), getJson(HEALTH_URL)]);
    const direct = health.status === 'fulfilled' ? readHealth(health.value) : undefined;
    live = direct?.api ? direct : undefined;
    if (data.status === 'fulfilled' && data.value?.services) status = data.value;
    failed = !status;
    now = Date.now();
  }

  onMount(() => {
    document.documentElement.lang = lang;
    document.title = t.title;
    refresh();
    const timer = setInterval(() => document.hidden || refresh(), MINUTE);
    return () => clearInterval(timer);
  });

  function dayState(day: Day | undefined, broken: boolean) {
    if (!day) return { tone: 'none', text: t.noData };
    if (!day.down) return broken ? { tone: 'partial', text: t.outage } : { tone: 'up', text: t.dayUp };
    const length = duration(new Date(0).toISOString(), new Date(day.down * MINUTE).toISOString());
    return { tone: day.down < 60 ? 'partial' : 'down', text: t.dayDown(length) };
  }
</script>

{#snippet thread(outage: Outage, comments: Comment[])}
  {#each updates(outage, comments) as update (update.label + update.at + update.text)}
    <p class="update"><strong>{update.label}</strong> - {update.text}<time datetime={update.at}>{dateTime(update.at)}</time></p>
  {/each}
{/snippet}

{#snippet incident(outage: Outage)}
  <article>
    <h4>
      <button type="button" class={['title', !outage.end && 'bad']} onclick={() => (selected = { title: names(outage.services), outages: [outage] })}>
        {t.incidentTitle(names(outage.services))}
      </button>
    </h4>
    {#await messages(outage.issues)}
      {@render thread(outage, [])}
    {:then comments}
      {@render thread(outage, comments)}
    {:catch}
      {@render thread(outage, [])}
    {/await}
  </article>
{/snippet}

<div use:tooltips={{ delay: 80 }}>
  <header>
    <nav class="column">
      <a href="https://dash.kotbo.fr">Dashboard</a>
      {#await import('./LangMenu.svelte') then { default: LangMenu }}
        <LangMenu />
      {/await}
    </nav>
    <a class="brand" href="https://kotbo.fr"><KotboMark size={64} alt="" /> Kotbo</a>
  </header>

  <main class="column">
    <a class="btn btn-tonal subscribe" href="https://discord.gg/Anh9ed9WRz">{t.subscribe}</a>

    <div class={['banner', down.length > 0 && 'banner--bad', !status && 'banner--idle']} role="status">
      {#if status}
        <h1>{down.length ? t.down(names(down), down.length > 1) : t.allUp}</h1>
        <p>{live ? t.live : t.checked(ago(Math.max(0, Math.round((now - Date.parse(status.checkedAt)) / MINUTE))))}</p>
      {:else if failed}
        <h1>{t.failed}</h1>
        <button type="button" class="btn btn-tonal" onclick={refresh}>{t.retry}</button>
      {:else}
        <h1>{t.loading}</h1>
      {/if}
    </div>

    {#if status}
      {@const { services } = status}
      {#each ongoing as outage (outage.start)}
        <div class="card active">{@render incident(outage)}</div>
      {/each}

      <section class="card">
        {#each SERVICES as id (id)}
          {@const measured = uptime(status, id, now)}
          {@const value = t.uptime(percent(measured.percent), measured.days)}
          <div class="row">
            <div class="line">
              <h2>{t.names[id]}</h2>
              <span class={['state', !isUp(id) && 'bad']}>{isUp(id) ? t.up : t.outage}</span>
            </div>
            <div class="days" role="group" aria-label="{t.names[id]}, {value}">
              {#each lastDays(now) as key (key)}
                {@const broken = outagesOn(outages, id, key)}
                {@const day = dayState(services[id].days[key], broken.length > 0)}
                {@const text = `${dayLabel(key)}, ${day.text}`}
                {#if broken.length}
                  <button
                    type="button"
                    class="day day--{day.tone}"
                    title={text}
                    aria-label={text}
                    onclick={() => (selected = { title: `${t.names[id]}, ${dayLabel(key)}`, outages: broken })}
                  ></button>
                {:else}
                  <span class="day day--{day.tone}" title={text}></span>
                {/if}
              {/each}
            </div>
            <div class="scale">
              <span class="from-long">{t.daysAgo(90)}</span>
              <span class="from-short">{t.daysAgo(30)}</span>
              <hr />
              <span title={value}>{t.available(percent(measured.percent))}</span>
              <hr />
              <span>{t.today}</span>
            </div>
          </div>
        {/each}
      </section>

      <h3>{t.response}</h3>
      <section class="card">
        {#each MEASURED as id (id)}
          {@const values = lastDays(now, 30).map((key) => services[id].days[key]).filter((day) => day?.n).map((day) => day!.ms)}
          <div class="row">
            <div class="line">
              <h2>{t.names[id]}</h2>
              <span class="ms">{values.length ? `${values.at(-1)} ms` : t.noData}</span>
            </div>
            <div class="chart">
              <Sparkline {values} color="var(--primary-color)" width={600} height={80} autoScale />
            </div>
          </div>
        {/each}
      </section>

      <h3>{t.incidents}</h3>
      {#each history as day (day.key)}
        <section class="history">
          <h4 class="date">{dayLabel(day.key)}</h4>
          {#each day.outages as outage (outage.start)}
            {@render incident(outage)}
          {:else}
            <p class="quiet">{day.key === localDay(now) ? t.quietToday : t.quietDay}</p>
          {/each}
        </section>
      {/each}
      <button type="button" class="btn btn-tonal more" onclick={() => (fullHistory = !fullHistory)}>
        {fullHistory ? t.recentHistory : t.allHistory}
      </button>
    {/if}
  </main>

  <footer class="column">
    <a href="https://kotbo.fr">{t.website}</a>
    <a href="https://discord.gg/Anh9ed9WRz">{t.support}</a>
  </footer>
</div>

{#if selected}
  {#await import('./OutageDetail.svelte') then { default: OutageDetail }}
    <OutageDetail {...selected} onclose={() => (selected = undefined)} />
  {/await}
{/if}

<style>
  :global(body) {
    margin: 0;
    background: var(--background);
    color: var(--on-background);
    font-family: var(--font-body);
  }

  .column { box-sizing: border-box; width: 100%; max-width: 62rem; margin: 0 auto; padding-inline: 1rem; }

  /* Bandeau de marque, aux bleus du logo. */
  header { background: linear-gradient(150deg, #003366, #001a33 70%); color: #fff; padding-bottom: 3rem; }
  nav { display: flex; align-items: center; justify-content: flex-end; gap: 1.25rem; min-height: 2.75rem; padding-top: 0.75rem; }
  nav a { padding: 0.5rem 0; color: #cbd8e6; font-size: 0.875rem; text-decoration: none; }
  nav a:hover { color: #fff; text-decoration: underline; }
  .brand { display: flex; width: fit-content; align-items: center; gap: 1rem; margin: 1.5rem auto 0; color: #fff; font-size: 2.75rem; font-weight: 700; text-decoration: none; }

  main { display: flex; flex-direction: column; }
  .subscribe { align-self: flex-end; margin-top: -1.125rem; }

  .banner { margin-top: 1.5rem; padding: 1rem 1.25rem; border-radius: 0.5rem; background: #18743f; color: #fff; }
  .banner--bad { background: #b91c1c; }
  .banner--idle { background: var(--surface-container); color: var(--on-surface); }
  .banner h1 { margin: 0; font-size: 1.25rem; font-weight: 600; }
  .banner p { margin: 0.125rem 0 0; font-size: 0.875rem; opacity: 0.9; }
  .banner .btn { margin-top: 0.75rem; }

  .card { margin-top: 2rem; border: 1px solid var(--outline-variant); border-radius: 0.5rem; background: var(--surface-container-lowest); }
  .active { margin-top: 1rem; padding: 0 1.25rem; border-color: var(--error-color); }
  .row { padding: 1rem 1.25rem; }
  .row + .row { border-top: 1px solid var(--outline-variant); }

  h2, h3, h4 { margin: 0; }
  h2 { font-size: 1rem; font-weight: 500; }
  h3 { margin-top: 3rem; font-size: 0.875rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
  h3 + .card { margin-top: 1rem; }

  .line, .scale { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  .state { color: var(--primary-color); font-size: 0.875rem; }
  .bad { color: var(--error-color); }

  .days { display: flex; gap: 3px; height: 2.25rem; margin-top: 0.5rem; }
  .day { flex: 1; min-width: 0; padding: 0; border: 0; border-radius: 2px; background: var(--primary-color); }
  button.day { cursor: pointer; transition: transform 0.12s ease; }
  button.day:hover, button.day:focus-visible { transform: scaleY(1.2); }
  .day--partial { background: var(--warning-color); }
  .day--down { background: var(--error-color); }
  .day--none { background: var(--surface-container-high); }
  .day:hover { opacity: 0.7; }

  .scale { margin-top: 0.5rem; color: var(--on-surface-variant); font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
  .scale hr { flex: 1; margin: 0; border: 0; border-top: 1px solid var(--outline-variant); }
  .from-short { display: none; }

  .ms { color: var(--on-surface-variant); font-variant-numeric: tabular-nums; }
  .chart { margin-top: 0.75rem; }
  .chart :global(svg) { display: block; width: 100%; height: auto; }

  .history { margin-top: 1.5rem; }
  .date { padding-bottom: 0.375rem; border-bottom: 1px solid var(--outline-variant); font-size: 1.125rem; font-weight: 500; }
  .quiet { margin: 0.75rem 0 0; color: var(--on-surface-variant); font-size: 0.875rem; }
  article { padding: 1rem 0; }
  .title { padding: 0; border: 0; background: none; color: var(--warning-color); font: inherit; font-size: 1.0625rem; font-weight: 600; text-align: left; cursor: pointer; }
  .title.bad { color: var(--error-color); }
  .title:hover { text-decoration: underline; }
  .update { margin: 0.75rem 0 0; font-size: 0.9375rem; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; }
  .update time { display: block; color: var(--on-surface-variant); font-size: 0.8125rem; }
  .more { align-self: flex-start; margin-top: 2rem; }

  footer { display: flex; flex-wrap: wrap; gap: 1.25rem; margin-top: 3rem; padding-bottom: 2rem; }
  footer a { padding: 0.5rem 0; color: var(--on-surface-variant); font-size: 0.875rem; text-decoration: none; }
  footer a:hover { color: var(--on-surface); text-decoration: underline; }

  @media (max-width: 40rem) {
    .day:nth-last-child(n + 31) { display: none; }
    .from-long { display: none; }
    .from-short { display: inline; }
    .days { gap: 2px; }
  }
</style>
