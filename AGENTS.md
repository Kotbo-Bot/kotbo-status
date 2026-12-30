# AGENTS.md

Lis d'abord le [README](./README.md).

- Bun uniquement.
- `src/status.ts` est partagé entre la page et le moniteur : aucune API du navigateur ni de Bun dedans.
- Pour ajouter un service : `SERVICES` dans `src/status.ts`, son nom en français et en anglais dans `src/i18n.ts`, sa vérification dans `monitor/check.ts`, et son entrée dans `status.json` sur la branche `data`.
- Tout texte visible passe par `src/i18n.ts`, en français et en anglais.
- Dans la page d'accueil, n'importe pas `Papicon`, ni un composant de `@kotbo/ui` qui l'utilise (`ListRow`, `Callout`, `Button`…) : il embarque tout le registre d'icônes. Les classes CSS (`list-row`, `btn`) suffisent. `OutageDetail.svelte` et `ResponseTimes.svelte` y ont droit, car ils sont chargés à part.
- Ne réécris jamais `status.json` à partir de rien.
