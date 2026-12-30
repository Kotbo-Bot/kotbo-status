/** Messages de l'équipe, écrits en commentaires sur les issues de panne. */
const REPO = 'Kotbo-Bot/kotbo-status';
const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];
// GitHub limite à 60 requêtes par heure et par visiteur : on ne redemande pas avant cinq minutes.
const TTL = 5 * 60_000;

export interface Comment { body: string; created_at: string; author_association: string; user: { type: string } }

export const issueUrl = (issue: number) => `https://github.com/${REPO}/issues/${issue}`;

const cache = new Map<number, { at: number; comments: Promise<Comment[]> }>();

function load(issue: number): Promise<Comment[]> {
  const known = cache.get(issue);
  if (known && Date.now() - known.at < TTL) return known.comments;
  const comments = fetch(`https://api.github.com/repos/${REPO}/issues/${issue}/comments?per_page=100`, {
    signal: AbortSignal.timeout(10_000),
  }).then((response) => {
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    return response.json() as Promise<Comment[]>;
  });
  comments.catch(() => cache.delete(issue));
  cache.set(issue, { at: Date.now(), comments });
  return comments;
}

/**
 * Le dépôt est public : les auteurs hors équipe sont ignorés, comme les messages automatiques,
 * et un texte recopié sur plusieurs issues n'apparaît qu'une fois.
 */
export async function messages(issues: number[]): Promise<Comment[]> {
  const pages = await Promise.all(issues.map(load));
  const seen = new Set<string>();
  return pages
    .flat()
    .filter(({ body, author_association, user }) =>
      TEAM.includes(author_association) && user.type !== 'Bot' && !body.startsWith('**Resolved:**'))
    .toSorted((a, b) => a.created_at.localeCompare(b.created_at))
    .filter(({ body }) => !seen.has(body.trim()) && seen.add(body.trim()));
}
