<!-- Clair ou sombre : celui du système tant qu'on n'a rien choisi, puis le choix mémorisé ; icônes en SVG pour ne pas charger le registre. -->
<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { t } from './i18n.ts';

  type Theme = 'light' | 'dark';

  /** Le thème réellement affiché : les graphiques lisent leurs couleurs à la création. */
  let { dark = $bindable(false) }: { dark?: boolean } = $props();

  const system = new MediaQuery('prefers-color-scheme: dark');
  const THEMES: Theme[] = ['light', 'dark'];
  const ICONS: Record<Theme, string> = {
    light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    dark: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
  };

  function stored(): Theme | undefined {
    try {
      const value = localStorage.getItem('theme') as Theme;
      return THEMES.includes(value) ? value : undefined;
    } catch {
      return undefined;
    }
  }

  /** Vide tant que le visiteur n'a rien choisi : la page suit alors le système. */
  let choice = $state(stored());
  const theme = $derived(choice ?? (system.current ? 'dark' : 'light'));

  $effect.pre(() => {
    const root = document.documentElement;
    if (choice) root.dataset.theme = choice;
    // Certaines règles de Kotbo UI ne regardent que la classe.
    root.classList.toggle('dark', choice === 'dark');
    root.style.colorScheme = choice ?? 'light dark';
    dark = theme === 'dark';
  });

  function choose(value: Theme) {
    choice = value;
    try {
      localStorage.setItem('theme', value);
    } catch {
      /* stockage indisponible : le choix vaut pour la visite */
    }
  }
</script>

<div class="segmented slider theme" class:slider--second={theme === 'dark'} role="radiogroup" aria-label={t.theme}>
  {#each THEMES as value (value)}
    <button type="button" class="segmented__option" role="radio" aria-checked={theme === value} aria-label={t.themes[value]} title={t.themes[value]} onclick={() => choose(value)}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONS[value]} /></svg>
    </button>
  {/each}
</div>
