<!-- Détail d'une ou plusieurs pannes. Chargé au clic : la fenêtre de Kotbo UI embarque le registre d'icônes. -->
<script lang="ts">
  import { configureKotboUi, Modal } from '@kotbo/ui';
  import { dateTime, list, t } from './i18n.ts';
  import { duration, type Outage } from './status.ts';

  const { title, outages, onclose }: { title: string; outages: Outage[]; onclose: () => void } = $props();

  const REPO = 'Kotbo-Bot/kotbo-status';
  const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

  interface Comment { body: string; created_at: string; author_association: string; user: { type: string } }

  configureKotboUi({ messages: { common_close: () => t.close } });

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

<Modal open {title} onClose={onclose} size="lg">
  {#each outages as outage (outage.start)}
    <article>
      {#if outages.length > 1}<h4>{list(outage.services.map((id) => t.names[id]))}</h4>{/if}

      <dl>
        {#each outage.incidents as incident (incident.service + incident.start)}
          <div>
            <dt>{t.names[incident.service]}</dt>
            <dd>
              <strong>{incident.end ? duration(incident.start, incident.end) : t.ongoing}</strong>
              <span>{incident.end ? t.period(dateTime(incident.start), dateTime(incident.end)) : t.since(dateTime(incident.start))}</span>
            </dd>
          </div>
        {/each}
      </dl>

      <h5>{t.messages}</h5>
      {#await messages(outage.issues)}
        <p class="muted" role="status">{t.messagesLoading}</p>
      {:then comments}
        {#each comments as comment (comment.created_at + comment.body)}
          <blockquote>
            <p>{comment.body.trim()}</p>
            <time datetime={comment.created_at}>{dateTime(comment.created_at)}</time>
          </blockquote>
        {:else}
          <p class="muted">{t.noMessage}</p>
        {/each}
      {:catch}
        <p class="muted">{t.messagesFailed}</p>
      {/await}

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

<style>
  article + article { margin-top: 1.5rem; padding-top: 1.5rem; border-top: 1px solid var(--outline-variant); }
  h4 { margin: 0 0 0.75rem; font-size: 1rem; font-weight: 600; }
  h5 { margin: 1.25rem 0 0.5rem; font-size: 0.8125rem; font-weight: 600; color: var(--on-surface-variant); }

  dl { margin: 0; }
  dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.125rem 1rem; padding: 0.5rem 0; }
  dl div + div { border-top: 1px solid var(--outline-variant); }
  dt { font-weight: 500; }
  dd { display: flex; flex-wrap: wrap; gap: 0 0.75rem; margin: 0; font-variant-numeric: tabular-nums; }
  dd span, .muted, time { color: var(--on-surface-variant); font-size: 0.8125rem; }

  blockquote { margin: 0 0 0.5rem; padding: 0.75rem 1rem; border-radius: 0.875rem; background: var(--surface-container); }
  blockquote p { margin: 0 0 0.25rem; font-size: 0.9375rem; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; }
  .muted { margin: 0; }
  .issues { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 1rem 0 0; }
</style>
