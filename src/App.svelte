<script lang="ts">
  import { KotboMark, ListGroup } from '@kotbo/ui';
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import ThemeSwitch from './ThemeSwitch.svelte';
  import { ago, dateTime, dayLabel, lang, list, percent, t } from './i18n.ts';
  import {
    duration, groupIncidents, HEALTH_URL, lastDays, MINUTE, outagesOn, readHealth, SERVICES, uptime,
    type Day, type Outage, type ServiceId, type Status,
  } from './status.ts';

  const DATA_URL = 'https://raw.githubusercontent.com/Kotbo-Bot/kotbo-status/data/status.json';

  let status = $state.raw<Status>();
  let live = $state.raw<Partial<Record<ServiceId, boolean>>>();
  let failed = $state(false);
  let selected = $state.raw<{ title: string; outages: Outage[] }>();
  let now = $state(Date.now());
  let dark = $state(false);
  /** La langue visée : la pastille y glisse avant que la page ne se recharge. */
  let target = $state(lang);

  function switchLanguage(event: MouseEvent, code: typeof lang) {
    // Ouvrir dans un nouvel onglet reste un lien ordinaire.
    if (event.ctrlKey || event.metaKey || event.shiftKey || code === lang) return;
    event.preventDefault();
    target = code;
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
    setTimeout(() => (location.search = `?lang=${code}`), delay);
  }
  /** Jour survolé : il reste actif entre deux barres, jusqu'à ce qu'on quitte la ligne. */
  let tip = $state.raw<{ day: string; text: string; x: number; y: number; touch: boolean }>();

  /** `touch` : bulle plus grosse, au-dessus de la ligne pour ne pas finir sous le pouce. */
  function show(bar: HTMLElement, touch = false) {
    const { left, width, top, bottom } = bar.getBoundingClientRect();
    const x = Math.max(136, Math.min(left + width / 2, window.innerWidth - 136));
    tip = { day: bar.dataset.day!, text: bar.dataset.tip!, x, y: touch ? top - 16 : bottom + 8, touch };
  }
  function point(event: Event) {
    // Au doigt, c'est le geste ci-dessous qui décide.
    if ((event as PointerEvent).pointerType === 'touch') return;
    const bar = (event.target as Element).closest<HTMLElement>('[data-day]');
    if (bar) show(bar);
  }
  const unpoint = () => (tip = undefined);

  /** Sur téléphone, 90 barres seraient trop fines : 30 à la fois, 0 étant les plus récentes. */
  const narrow = new MediaQuery('max-width: 40rem');
  let page = $state(0);
  let direction = $state(1);
  const shown = $derived(narrow.current ? lastDays(now).slice(60 - 30 * page, 90 - 30 * page) : lastDays(now));

  function turn(step: number) {
    const next = Math.max(0, Math.min(2, page + step));
    if (next === page) return;
    direction = step;
    page = next;
    unpoint();
  }

  // Glisser lentement lit les jours un à un ; un coup sec change de période.
  let finger: { x: number; y: number; at: number; now: number; row: HTMLElement } | undefined;
  let hold: ReturnType<typeof setTimeout>;

  function scrub(row: HTMLElement, x: number) {
    const { left, width } = row.getBoundingClientRect();
    const index = Math.floor(((x - left) / width) * row.children.length);
    show(row.children[Math.max(0, Math.min(index, row.children.length - 1))] as HTMLElement, true);
  }
  function touchStart(event: PointerEvent) {
    if (event.pointerType !== 'touch') return;
    const { clientX: x, clientY: y, timeStamp: at } = event;
    finger = { x, y, at, now: x, row: event.currentTarget as HTMLElement };
    hold = setTimeout(() => finger && scrub(finger.row, finger.now), 150);
  }
  function touchMove(event: PointerEvent) {
    if (!finger || event.pointerType !== 'touch') return;
    finger.now = event.clientX;
    if (event.timeStamp - finger.at > 150) scrub(finger.row, event.clientX);
  }
  function touchEnd(event: PointerEvent) {
    clearTimeout(hold);
    if (!finger) return;
    const dx = event.clientX - finger.x;
    const dy = event.clientY - finger.y;
    if (event.timeStamp - finger.at < 250 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1);
    else if (Math.hypot(dx, dy) < 8) scrub(finger.row, event.clientX);
    finger = undefined;
  }
  /** Le navigateur a pris le geste pour faire défiler la page. */
  function touchCancel() {
    clearTimeout(hold);
    finger = undefined;
    unpoint();
  }

  const isUp = (id: ServiceId) => live?.[id] ?? status!.services[id].up;
  const down = $derived(status ? SERVICES.filter((id) => !isUp(id)) : []);
  const outages = $derived(status ? groupIncidents(status.incidents) : []);
  const ongoing = $derived(outages.filter((outage) => !outage.end));
  const names = (ids: readonly ServiceId[]) => list(ids.map((id) => t.names[id]));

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

<svelte:window onscroll={unpoint} onpointerdown={(event) => (event.target as Element).closest('.days') || unpoint()} />

<div class="page">
  <header>
    <a class="brand" href="https://kotbo.fr"><KotboMark size={28} alt="" /> Kotbo</a>
    <nav>
      <a href="https://dash.kotbo.fr">Dashboard</a>
      <a class="btn btn-tonal btn-sm" href="https://discord.gg/Anh9ed9WRz">{t.subscribe}</a>
      <!-- Deux langues : un sélecteur suffit. Des liens, car changer de langue recharge la page. -->
      <div class="segmented slider" class:slider--second={target === 'en'} role="group" aria-label={t.language}>
        {#each ['fr', 'en'] as const as code (code)}
          <a class={['segmented__option', code === target && 'picked']} href="?lang={code}" hreflang={code} aria-current={code === lang} onclick={(event) => switchLanguage(event, code)}>{code.toUpperCase()}</a>
        {/each}
      </div>
      <ThemeSwitch bind:dark />
    </nav>
  </header>

  <main>
    <div class={['banner', down.length > 0 && 'banner--bad', !status && 'banner--idle']} role="status">
      {#if status}
        <h1>{down.length ? t.down(names(down), down.length > 1) : t.allUp}</h1>
        <p>{live ? t.live : t.checked(ago(Math.max(0, Math.round((now - Date.parse(status.checkedAt)) / MINUTE))))}</p>
        {#if ongoing.length}
          <button type="button" class="btn btn-tonal" onclick={() => (selected = { title: t.outage, outages: ongoing })}>{t.details}</button>
        {/if}
      {:else if failed}
        <h1>{t.failed}</h1>
        <button type="button" class="btn btn-tonal" onclick={refresh}>{t.retry}</button>
      {:else}
        <h1>{t.loading}</h1>
      {/if}
    </div>

    {#if status}
      {@const { services } = status}
      <ListGroup title={t.services}>
        {#each SERVICES as id (id)}
          {@const measured = uptime(status, id, now)}
          {@const value = t.uptime(percent(measured.percent), measured.days)}
          <!-- Le survol n'ajoute rien au clavier : chaque barre cliquable porte déjà son texte. -->
          <!-- svelte-ignore a11y_no_static_element_interactions, a11y_mouse_events_have_key_events -->
          <div class="list-row list-row--stacked" onpointerover={point} onpointerleave={(event) => event.pointerType === 'touch' || unpoint()} onfocusin={point} onfocusout={unpoint}>
            <div class="line">
              <span class="list-row__label">{t.names[id]}</span>
              <span class="state" class:bad={!isUp(id)}>{isUp(id) ? t.up : t.outage}</span>
            </div>
            {#key page}
              <div
                class="days"
                role="group"
                aria-label="{t.names[id]}, {value}"
                style:--from="{direction * -2}rem"
                onpointerdown={touchStart}
                onpointermove={touchMove}
                onpointerup={touchEnd}
                onpointercancel={touchCancel}
              >
                {#each shown as key (key)}
                  {@const broken = outagesOn(outages, id, key)}
                  {@const day = dayState(services[id].days[key], broken.length > 0)}
                  {@const text = `${dayLabel(key)}, ${day.text}`}
                  {#if broken.length}
                    <button
                      type="button"
                      class={['day', `day--${day.tone}`, tip?.day === id + key && 'day--active']}
                      data-day={id + key}
                      data-tip={text}
                      aria-label={text}
                      onclick={() => (selected = { title: `${t.names[id]}, ${dayLabel(key)}`, outages: broken })}
                    ></button>
                  {:else}
                    <span class={['day', `day--${day.tone}`, tip?.day === id + key && 'day--active']} data-day={id + key} data-tip={text}></span>
                  {/if}
                {/each}
              </div>
            {/key}
            <div class="line list-row__desc">
              {#if narrow.current}
                <button type="button" class="turn" disabled={page === 2} onclick={() => turn(1)}>‹ {t.daysAgo(30 * (page + 1))}</button>
                <span>{value}</span>
                <button type="button" class="turn" disabled={page === 0} onclick={() => turn(-1)}>{page ? `${t.daysAgo(30 * page)} ›` : t.today}</button>
              {:else}
                <span>{t.daysAgo(90)}</span>
                <span>{value}</span>
                <span>{t.today}</span>
              {/if}
            </div>
          </div>
        {/each}
      </ListGroup>

      {#await import('./ResponseTimes.svelte') then { default: ResponseTimes }}
        <ResponseTimes {status} {now} {dark} />
      {/await}

      <ListGroup title={t.incidents}>
        {#each outages as outage (outage.start)}
          <button
            type="button"
            class="list-row list-row--pressable"
            onclick={() => (selected = { title: names(outage.services), outages: [outage] })}
          >
            <span class="list-row__body">
              <span class="list-row__label">{names(outage.services)}</span>
              <span class="list-row__desc"><time datetime={outage.start}>{dateTime(outage.start)}</time></span>
            </span>
            <span class="list-row__control">{outage.end ? duration(outage.start, outage.end) : t.ongoing}</span>
          </button>
        {:else}
          <div class="list-row">{t.noIncident}</div>
        {/each}
      </ListGroup>
    {/if}
  </main>

  <footer>
    <a href="https://kotbo.fr">{t.website}</a>
    <a href="https://discord.gg/Anh9ed9WRz">{t.support}</a>
  </footer>
</div>

{#if tip && !selected}
  <div class={['app-tooltip', tip.touch && 'app-tooltip--touch']} role="tooltip" style="left: {tip.x}px; top: {tip.y}px">{tip.text}</div>
{/if}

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

  .page {
    box-sizing: border-box;
    max-width: 68rem;
    min-height: 100dvh;
    margin: 0 auto;
    padding: 1.25rem 1rem 2rem;
    display: flex;
    flex-direction: column;
  }

  header, footer, .line { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  header a:not(.btn, .segmented__option), footer a { padding: 0.5rem 0; color: var(--on-surface-variant); font-size: 0.875rem; text-decoration: none; }
  header a:not(.btn, .segmented__option):hover, footer a:hover { color: var(--on-surface); text-decoration: underline; }
  header .brand { display: inline-flex; align-items: center; gap: 0.5rem; color: var(--on-surface); font-size: 1rem; font-weight: 700; }
  header { flex-wrap: wrap; }
  nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  nav .btn { text-decoration: none; }
  .segmented__option { text-decoration: none; }
  @media (min-width: 48rem) {
    :global(header .segmented__option) { min-height: 1.625rem; padding: 0 0.625rem; }
  }
  /* Sélecteurs à deux choix : la pastille glisse avec la courbe du SlidingTabs de Kotbo UI. */
  :global(.slider) { position: relative; gap: 0; overflow: hidden; }
  :global(.slider::before) {
    content: '';
    position: absolute;
    inset: 0.1875rem auto 0.1875rem 0.1875rem;
    width: calc(50% - 0.1875rem);
    border-radius: 9999px;
    background: var(--surface-container-highest);
    transition: transform 0.36s cubic-bezier(0.3, 1.35, 0.5, 1);
  }
  :global(.slider--second::before) { transform: translateX(100%); }
  :global(.slider .segmented__option) { position: relative; flex: 1 1 0; }
  :global(.slider .segmented__option[aria-checked]) { background: transparent; box-shadow: none; }
  :global(.slider .segmented__option[aria-checked="true"]), :global(.slider .picked) { color: var(--on-surface); }
  @media (prefers-reduced-motion: reduce) { :global(.slider::before) { transition: none; } }
  .app-tooltip { width: max-content; transform: translateX(-50%); }
  .day--active { transform: scaleY(1.2); }
  .app-tooltip--touch { transform: translate(-50%, -100%); padding: 0.75rem 1rem; font-size: 1rem; font-weight: 600; }
  /* Le défilement vertical reste au navigateur, l'horizontal au geste. */
  .days { touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .turn { padding: 0; border: 0; background: none; color: inherit; font: inherit; }
  .turn:disabled { opacity: 0.5; }
  footer { justify-content: flex-start; flex-wrap: wrap; margin-top: 2.5rem; }

  main { flex: 1; display: flex; flex-direction: column; gap: 2rem; }
  .banner { margin-top: 1.5rem; padding: 1rem 1.25rem; border-radius: 0.5rem; background: #18743f; color: #fff; }
  .banner--bad { background: #b91c1c; }
  .banner--idle { background: var(--surface-container); color: var(--on-surface); }
  h1 { margin: 0; font-size: 1.25rem; font-weight: 600; text-wrap: balance; }
  .banner p { margin: 0.125rem 0 0; font-size: 0.875rem; opacity: 0.9; }
  .banner .btn { margin-top: 0.75rem; }

  .state { color: var(--primary-color); font-size: 0.875rem; font-weight: 600; }
  .bad { color: var(--error-color); }

  .days { display: flex; gap: 3px; height: 2.25rem; }
  .day { flex: 1; min-width: 0; padding: 0; border: 0; border-radius: 3px; background: var(--primary-color); }
  button.day { cursor: pointer; transition: transform 0.12s ease; }
  button.day:focus-visible { transform: scaleY(1.2); }
  @keyframes turn { from { opacity: 0; transform: translateX(var(--from)); } }
  @media (prefers-reduced-motion: reduce) { .days { animation: none !important; } }
  .day--partial { background: var(--warning-color); }
  .day--down { background: var(--error-color); }
  .day--none { background: var(--surface-container-high); }

  .list-row__control, .list-row__desc { font-variant-numeric: tabular-nums; }

  /* Sur téléphone, 90 barres seraient trop fines pour le doigt : les 30 dernières suffisent. */
  @media (max-width: 40rem) {
    /* En-tête : la marque et les réglages sur une ligne, les liens dessous. */
    header { display: grid; grid-template-columns: 1fr auto auto; gap: 0.75rem 0.5rem; }
    nav { display: contents; }
    nav > .segmented { grid-area: 1 / 2; }
    nav > :global(.theme) { grid-area: 1 / 3; }
    nav > a[href*="dash"] { grid-area: 2 / 1; justify-self: start; }
    nav > .btn { grid-area: 2 / 2 / auto / 4; justify-self: end; }
    .days { animation: turn 0.25s ease; }
    .day--active { transform: scaleY(1.5); }
    .list-row__desc { gap: 0.5rem; font-size: 0.75rem; white-space: nowrap; }
  }
</style>
