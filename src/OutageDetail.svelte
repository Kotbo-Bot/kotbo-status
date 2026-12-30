<!-- Détail d'une ou plusieurs pannes. Chargé au clic : la fenêtre de Kotbo UI embarque le registre d'icônes. -->
<script lang="ts">
  import { BottomSheet, configureKotboUi, Modal, Timeline, type TimelineItem } from '@kotbo/ui';
  import { issueUrl, messages, type Comment } from './comments.ts';
  import { dateTime, list, period, t } from './i18n.ts';
  import { duration, type Outage } from './status.ts';

  const { title, outages, onclose }: { title: string; outages: Outage[]; onclose: () => void } = $props();

  configureKotboUi({ messages: { common_close: () => t.close, sheet_resize: () => t.resize } });

  /** Sur téléphone, la feuille aimantée de Kotbo UI remplace la fenêtre. */
  const phone = matchMedia('(max-width: 40rem)').matches;
  const subtitle = $derived(outages.length === 1 ? when(outages[0]!) : '');

  /** Durée, jusqu'à maintenant si la panne est en cours. */
  const length = (start: string, end: string | null) => duration(start, end ?? new Date().toISOString());
  const when = ({ start, end }: Outage) => (end ? period(start, end) : t.since(dateTime(start)));

  const step = (title: string, date: string, tone: TimelineItem['tone']): TimelineItem =>
    ({ title, meta: dateTime(date), datetime: date, tone });
  const note = (comment: Comment): TimelineItem =>
    ({ ...step(t.team, comment.created_at, 'neutral'), text: comment.body.trim() });

  /** Détection, messages de l'équipe, rétablissement ; les messages écrits après la fin suivent. */
  function steps(outage: Outage, comments: Comment[], waiting?: string): TimelineItem[] {
    const { start, end } = outage;
    const during = comments.filter((c) => !end || c.created_at <= end).map(note);
    const after = comments.filter((c) => end && c.created_at > end).map(note);
    const closing: TimelineItem = end
      ? step(t.restored, end, 'primary')
      : { title: t.stillDown, tone: 'error', live: true };
    return [step(t.detected, start, 'error'), ...(waiting ? [{ meta: waiting }] : []), ...during, closing, ...after];
  }
</script>

{#snippet detail()}
  {#each outages as outage (outage.start)}
    {@const total = length(outage.start, outage.end)}
    <article>
      {#if outages.length > 1}
        <h4>{list(outage.services.map((id) => t.names[id]))}</h4>
        <p class="muted">{when(outage)}</p>
      {/if}

      <p class="summary">
        <span class={['badge', !outage.end && 'badge--live']}>{outage.end ? t.resolved : t.active}</span>
        <strong>{total}</strong>
      </p>

      {#if outage.incidents.length > 1}
        <ul class="services">
          {#each outage.incidents as incident (incident.service + incident.start)}
            {@const own = length(incident.start, incident.end)}
            <li>{t.names[incident.service]}{#if own !== total} <span>{own}</span>{/if}</li>
          {/each}
        </ul>
      {/if}

      <div class="steps">
        {#await messages(outage.issues)}
          <Timeline items={steps(outage, [], t.messagesLoading)} />
        {:then comments}
          <Timeline items={steps(outage, comments)} />
        {:catch}
          <Timeline items={steps(outage, [], t.messagesFailed)} />
        {/await}
      </div>

      {#if outage.issues.length}
        <p class="issues">
          {#each outage.issues as issue (issue)}
            <a class="btn btn-tonal btn-sm" href={issueUrl(issue)} target="_blank" rel="noopener noreferrer">
              {t.issue(issue)}
            </a>
          {/each}
        </p>
      {/if}
    </article>
  {/each}
{/snippet}

{#if phone}
  <BottomSheet open {title} {subtitle} {onclose} start={outages.length === 1 ? 'half' : 'full'}>
    <div class="sheet-detail">{@render detail()}</div>
  </BottomSheet>
{:else}
  <Modal open {title} {subtitle} onClose={onclose} size="md">
    {@render detail()}
  </Modal>
{/if}

<style>
  /* La feuille de Kotbo UI suppose la remise à zéro de Tailwind, absente ici. */
  :global(.sheet__grabber), :global(.sheet__close) { padding: 0; border: 0; background: none; }
  :global(.sheet__title), :global(.sheet__subtitle) { margin: 0; }
  .sheet-detail { padding: 0.25rem 0.5rem 1.5rem; }
  article + article { margin-top: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--outline-variant); }
  h4, p { margin: 0; }
  h4 { font-size: 1rem; font-weight: 600; }

  .summary { display: flex; align-items: center; gap: 0.75rem; }
  .summary strong { font-size: 1.5rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  article > .muted + .summary { margin-top: 0.75rem; }
  .badge { padding: 0.25rem 0.75rem; border-radius: 9999px; background: var(--primary-container-color); color: var(--on-primary-container-color); font-size: 0.8125rem; font-weight: 600; }
  .badge--live { background: var(--error-container-color); color: var(--on-error-container-color); }

  .services { display: flex; flex-wrap: wrap; gap: 0.375rem; margin: 0.75rem 0 0; padding: 0; list-style: none; }
  .services li { padding: 0.25rem 0.625rem; border-radius: 0.5rem; background: var(--surface-container); font-size: 0.8125rem; }
  .services span, .muted { color: var(--on-surface-variant); font-size: 0.8125rem; }
  .services span { margin-left: 0.375rem; }

  .steps { margin-top: 1.5rem; }
  .issues { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1.5rem; }
</style>
