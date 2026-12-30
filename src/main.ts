import '@fontsource/sn-pro/latin-400.css';
import '@fontsource/sn-pro/latin-500.css';
import '@fontsource/sn-pro/latin-600.css';
import '@fontsource/sn-pro/latin-700.css';
import './reset.css';
import '@kotbo/ui/styles.css';
import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
