<!-- Détail d'une ou plusieurs pannes. Chargé au clic : la fenêtre de Kotbo UI embarque le registre d'icônes. -->
<script lang="ts">
  import { configureKotboUi, Modal } from '@kotbo/ui';
  import { dateTime, list, period, t } from './i18n.ts';
  import { duration, type Outage } from './status.ts';

  const { title, outages, onclose }: { title: string; outages: Outage[]; onclose: () => void } = $props();

  const REPO = 'Kotbo-Bot/kotbo-status';
  const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

  interface Comment { body: string; created_at: string; author_association: string; user: { type: string } }

  configureKotboUi({ messages: { common_close: () => t.close } });

  /** Durée, jusqu'à maintenant si la panne est en cours. */
  const length = (start: string, end: string | null) => duration(start, end ?? new Date().toISOString());
  const when = ({ start, end }: Outage) => (end ? period(start, end) : t.since(dateTime(start)));

  /**
   * Messages de l'équipe sur les issues de la panne. Le dépôt est public : les autres auteurs sont ignorés,
   * comme les messages automatiques, et un texte recopié sur plusieurs issues n'apparaît qu'une fois.
   */
  async function messages(issues: number[]): Promise<Comment[]> {
    const pages: Comment[][] = await Promise.all(
      issues.map(async (issue) => {
        const response = await fetch(`https://api.github.com/repos/${REPO}/issues/${issue}/comments?per_page=100`, {
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`GitHub ${response.status}`);
        return response.json();
      }),
    );
    const seen = new Set<string>();
    return pages
      .flat()
      .filter(({ body, author_association, user }) =>
        TEAM.includes(author_association) && user.type !== 'Bot' && !body.startsWith('**Resolved:**'))
      .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
      .filter(({ body }) => !seen.has(body.trim()) && seen.add(body.trim()));
  }
</script>

{#snippet note(comment: Comment)}
  <li>
    <p class="who">{t.team} · <time datetime={comment.created_at}>{dateTime(comment.created_at)}</time></p>
    <p class="text">{comment.body.trim()}</p>
  </li>
{/snippet}

<Modal open {title} subtitle={outages.length === 1 ? when(outages[0]!) : ''} onClose={onclose} size="md">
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

      <ol>
        <li class="bad">
          <p class="step">{t.detected}</p>
          <p class="who"><time datetime={outage.start}>{dateTime(outage.start)}</time></p>
        </li>

        {#await messages(outage.issues)}
          <li><p class="who" role="status">{t.messagesLoading}</p></li>
          {@render closing(outage)}
        {:then comments}
          {#each comments.filter((c) => !outage.end || c.created_at <= outage.end) as comment (comment.created_at + comment.body)}
            {@render note(comment)}
          {/each}
          {@render closing(outage)}
          {#each comments.filter((c) => outage.end && c.created_at > outage.end) as comment (comment.created_at + comment.body)}
            {@render note(comment)}
          {/each}
        {:catch}
          <li><p class="who">{t.messagesFailed}</p></li>
          {@render closing(outage)}
        {/await}
      </ol>

      {#if outage.issues.length}
        <p class="issues">
          {#each outage.issues as issue (issue)}
            <a class="btn btn-tonal btn-sm" href="https://github.com/{REPO}/issues/{issue}" target="_blank" rel="noopener noreferrer">
              {t.issue(issue)}
            </a>
          {/each}
        </p>
      {/if}
    </article>
  {/each}
</Modal>

{#snippet closing(outage: Outage)}
  <li class={outage.end ? 'good' : 'bad live'}>
    <p class="step">{outage.end ? t.restored : t.stillDown}</p>
    {#if outage.end}<p class="who"><time datetime={outage.end}>{dateTime(outage.end)}</time></p>{/if}
  </li>
{/snippet}

<style>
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
  .services span, .muted, .who { color: var(--on-surface-variant); font-size: 0.8125rem; }

  ol { margin: 1.5rem 0 0; padding: 0; list-style: none; }
  ol li { position: relative; padding: 0 0 1.25rem 1.75rem; }
  ol li:last-child { padding-bottom: 0; }
  /* Le point de l'étape, et le trait qui le relie à la suivante. */
  ol li::before { content: ''; position: absolute; top: 0.3rem; left: 0.125rem; width: 0.625rem; height: 0.625rem; border-radius: 9999px; background: var(--surface-container-highest); }
  ol li:not(:last-child)::after { content: ''; position: absolute; top: 1.2rem; bottom: 0.1rem; left: 0.40625rem; width: 1px; background: var(--outline-variant); }
  ol li.bad::before { background: var(--error-color); }
  ol li.good::before { background: var(--primary-color); }
  ol li.live::before { animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: 0.35; } }
  @media (prefers-reduced-motion: reduce) { ol li.live::before { animation: none; } }

  .step { font-size: 0.9375rem; font-weight: 600; }
  .text { margin-top: 0.25rem; font-size: 0.9375rem; line-height: 1.55; white-space: pre-line; overflow-wrap: anywhere; }
  .issues { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1.5rem; }
</style>
