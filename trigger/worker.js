/** Lance le workflow de surveillance toutes les 5 minutes, ce que le cron de GitHub ne garantit pas. */
export default {
  async scheduled(_event, env) {
    const response = await fetch(
      'https://api.github.com/repos/Kotbo-Bot/kotbo-status/actions/workflows/monitor.yml/dispatches',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'kotbo-status',
        },
        body: JSON.stringify({ ref: 'main' }),
      },
    );
    if (!response.ok) throw new Error(`GitHub a répondu ${response.status}`);
  },
};
