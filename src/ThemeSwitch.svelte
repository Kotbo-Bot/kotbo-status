<!-- Auto (suit le système), clair ou sombre. Le choix est mémorisé ; icônes en SVG pour ne pas charger le registre. -->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { t } from './i18n.ts';

  type Theme = 'auto' | 'light' | 'dark';

  /** Le thème réellement affiché : les graphiques lisent leurs couleurs à la création. */
  let { dark = $bindable(false) }: { dark?: boolean } = $props();

  const system = new MediaQuery('prefers-color-scheme: dark');
  const THEMES: Theme[] = ['auto', 'light', 'dark'];
  const ICONS: Record<Theme, string> = {
    auto: 'M3 4h18v12H3zM8 20h8M12 16v4',
    light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    dark: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
  };

  function stored(): Theme {
    try {
      const value = localStorage.getItem('theme') as Theme;
      return THEMES.includes(value) ? value : 'auto';
    } catch {
      return 'auto';
    }
  }

  let theme = $state(stored());

  $effect.pre(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
    // Certaines règles de Kotbo UI ne regardent que la classe.
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme === 'auto' ? 'light dark' : theme;
    dark = theme === 'dark' || (theme === 'auto' && system.current);
  });

  function choose(value: Theme) {
    theme = value;
    try {
      localStorage.setItem('theme', value);
    } catch {
      /* stockage indisponible : le choix vaut pour la visite */
    }
  }
</script>

<div class="segmented" role="radiogroup" aria-label={t.theme}>
  {#each THEMES as value (value)}
    <button type="button" class="segmented__option" role="radio" aria-checked={theme === value} aria-label={t.themes[value]} title={t.themes[value]} onclick={() => choose(value)}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONS[value]} /></svg>
    </button>
  {/each}
</div>
