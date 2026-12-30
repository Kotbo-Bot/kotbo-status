# Kotbo Status

Page d'état des services Kotbo : <https://status.kotbo.fr>

## Fonctionnement

- **Page** (`src/`) : Svelte et `@kotbo/ui`, publiée sur GitHub Pages par `site.yml` à chaque push sur `main`. Elle lit l'historique sur la branche `data` et interroge `https://api.kotbo.fr/health` en direct.
- **Surveillance** (`monitor/check.ts`) : lancée par `monitor.yml`. Elle vérifie l'API et le dashboard, met à jour `status.json` et prévient Discord quand un service tombe ou revient. Chaque panne ouvre une issue, fermée au retour des services.
- **Données** : `status.json`, seul fichier de la branche `data`. Cette branche ne garde qu'un commit, réécrit à chaque passage. Ne la supprime pas, elle contient tout l'historique.
- **Déclencheur** (`trigger/`) : un Worker Cloudflare lance la surveillance toutes les 5 minutes. Sans lui, le cron de GitHub prend le relais, mais il peut s'espacer de plusieurs heures.

## Informer pendant une panne

Commente l'issue de la panne : le message s'affiche dans le détail de la panne sur la page. Seuls les commentaires des membres de l'organisation sont repris.

## Développer

```bash
bun install
bun run dev
bun test
```

## Installer le déclencheur

Crée un jeton GitHub à accès restreint, limité à ce dépôt, avec la permission « Actions : lecture et écriture », puis :

```bash
cd trigger
bunx wrangler deploy
bunx wrangler secret put GITHUB_TOKEN
```

Le secret `NOTIFICATION_DISCORD_WEBHOOK_URL` du dépôt active les alertes Discord.
