<!-- Temps de réponse en Analytics v3. Chargé à part : la carte embarque Chart.js et le registre d'icônes. -->
<script lang="ts">
  import { configureKotboUi } from '@kotbo/ui/config';
  import { AnalyticsChartCard, fmtNumber, shortDate } from '@kotbo/ui/analytics';
  import { lang, t } from './i18n.ts';
  import { lastDays, type Status } from './status.ts';

  const { status, now, dark }: { status: Status; now: number; dark: boolean } = $props();

  configureKotboUi({ locale: lang, messages: t.analytics });

  let period = $state('30');
  const periods = [7, 30, 90].map((days) => ({ value: String(days), label: t.days(days) }));
  const ms = (value: number) => `${fmtNumber(Math.round(value))} ms`;

  const keys = $derived(lastDays(now, Number(period)));
  const metrics = $derived(
    (['dashboard', 'api'] as const).map((id, index) => {
      const values = keys.map((key) => (status.services[id].days[key]?.n ? status.services[id].days[key].ms : null));
      const last = values.findLast((value) => value !== null);
      return {
        id,
        label: t.names[id],
        value: last == null ? t.noData : ms(last),
        values,
        color: `var(--series-${index + 1})`,
        format: ms,
        aggregate: 'avg' as const,
        invert: true,
        canForecast: false,
      };
    }),
  );
</script>

<section>
  <h2 class="list-group__title">{t.response}</h2>
  <!-- Recréée au changement de thème : le graphique ne relit pas ses couleurs tout seul. -->
  {#key dark}
    <AnalyticsChartCard
      {metrics}
      labels={keys.map((key) => shortDate(key))}
      periodOptions={periods}
      {period}
      onPeriodChange={(value) => (period = value)}
      views={[]}
      smoothable={false}
      facts={[]}
      spanGaps={false}
    />
  {/key}
</section>

<style>
  section { display: flex; flex-direction: column; gap: 0.4375rem; min-width: 0; }
</style>
