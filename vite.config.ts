import { defineConfig } from 'vite';

// Relative asset paths, so a build also runs from a subfolder (such as /play/holdfast/).
export default defineConfig({ base: './' });
