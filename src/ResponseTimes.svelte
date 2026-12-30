<!-- Temps de réponse en Analytics v3. Chargé à part : la carte embarque Chart.js et le registre d'icônes. -->
<script lang="ts">
  import { FilterPills, swipeable } from '@kotbo/ui';
  import { configureKotboUi } from '@kotbo/ui/config';
  import { AnalyticsChartCard, fmtNumber, shortDate, TimeSeriesChart } from '@kotbo/ui/analytics';
  import { MediaQuery } from 'svelte/reactivity';
  import { lang, t } from './i18n.ts';
  import { lastDays, type Status } from './status.ts';

  const { status, now, dark }: { status: Status; now: number; dark: boolean } = $props();

  configureKotboUi({ locale: lang, messages: t.analytics });

  let period = $state('30');
  const periods = [7, 30, 90].map((days) => ({ value: String(days), label: t.days(days) }));
  const ms = (value: number) => `${fmtNumber(Math.round(value))} ms`;

  const keys = $derived(lastDays(now, Number(period)));
  const labels = $derived(keys.map((key) => shortDate(key)));
  const metrics = $derived(
    (['dashboard', 'api'] as const).map((id, index) => {
      const values = keys.map((key) => (status.services[id].days[key]?.n ? status.services[id].days[key].ms : null));
      const measured = values.filter((value) => value !== null);
      const average = measured.length ? measured.reduce((sum, value) => sum + value, 0) / measured.length : null;
      return {
        id,
        label: t.names[id],
        value: average === null ? t.noData : ms(average),
        values,
        color: `var(--series-${index + 1})`,
        format: ms,
        aggregate: 'avg' as const,
        invert: true,
        canForecast: false,
      };
    }),
  );

  /** Sur téléphone, la disposition de la page Analytics du dashboard : une mesure à la fois. */
  const phone = new MediaQuery('max-width: 639px');
  let active = $state(0);
  const metric = $derived(metrics[active]!);
</script>

<section>
  <h2 class="list-group__title">{t.response}</h2>
  <!-- Recréé au changement de thème : le graphique ne relit pas ses couleurs tout seul. -->
  {#key dark}
    {#if phone.current}
      <div class="card">
        <div class="rail" role="radiogroup" aria-label={t.response}>
          {#each metrics as item, index (item.id)}
            <button type="button" role="radio" aria-checked={index === active} onclick={() => (active = index)}>{item.label}</button>
          {/each}
        </div>
        <div class="hero" use:swipeable={{ index: active, count: metrics.length, onselect: (index) => (active = index) }}>
          <strong>{metric.value}</strong>
          <span>{metric.label} · {t.days(Number(period))}</span>
        </div>
        <TimeSeriesChart {labels} main={{ label: metric.label, color: metric.color, values: metric.values }} format={ms} spanGaps={false} height={200} />
        <FilterPills label={t.response} options={periods} value={period} onchange={(value) => (period = value)} class="periods" />
      </div>
    {:else}
      <AnalyticsChartCard
        {metrics}
        {labels}
        periodOptions={periods}
        {period}
        onPeriodChange={(value) => (period = value)}
        views={[]}
        smoothable={false}
        facts={[]}
        spanGaps={false}
      />
    {/if}
  {/key}
</section>

<style>
  section { display: flex; flex-direction: column; gap: 0.4375rem; min-width: 0; }

  /* Repris de MetricHero et ActivityChartCard du dashboard. */
  .card { display: flex; flex-direction: column; gap: 0.625rem; min-width: 0; padding: 0.875rem; border: 1px solid var(--outline-variant); border-radius: 0.875rem; background: var(--surface-container-lowest); }
  .rail { display: flex; gap: 0.125rem; padding: 0.1875rem; border-radius: 1.25rem; background: var(--surface-container); }
  .rail button { flex: 1 1 0; min-height: 2.25rem; border-radius: 999px; color: var(--on-surface-variant); font-size: 0.8125rem; }
  .rail button[aria-checked='true'] { background: var(--surface-container-highest); color: var(--on-surface); font-weight: 600; }
  .hero { display: flex; flex-direction: column; align-items: center; gap: 0.125rem; }
  .hero strong { font-size: 3rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .hero span { color: var(--on-surface-variant); font-size: 0.8125rem; }
  .card :global(.periods) { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
  .card :global(.periods .filter-pill) { justify-content: center; min-height: 2.5rem; }
</style>
