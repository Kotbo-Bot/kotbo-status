<!-- Choix de la langue. Chargé à part : le Menu de Kotbo UI embarque le registre d'icônes. -->
<script lang="ts">
  import { Menu } from '@kotbo/ui';
  import { lang, t } from './i18n.ts';

  const LANGUAGES = { fr: 'Français', en: 'English' };

  const items = Object.entries(LANGUAGES).map(([code, label]) => ({
    label,
    icon: code === lang ? 'check' : 'globe',
    onselect: () => (location.search = `?lang=${code}`),
  }));
</script>

<Menu {items} label={t.language} icon="globe" text={LANGUAGES[lang]} />
