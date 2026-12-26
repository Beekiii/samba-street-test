import { defineConfig } from 'astro/config';
import { FOLDER, fundingStorage } from './src/dashboard/funding/storage.mjs';

// The private dashboard (/dashboard/funding) is on the website, but empty: the data only comes from
// a private database after signing in (see src/dashboard/funding/online.ts).
const privateDashboard = {
  name: 'private-dashboard',
  hooks: {
    'astro:config:setup': ({ command, injectRoute, updateConfig }) => {
      injectRoute({ pattern: '/dashboard/funding', entrypoint: './src/dashboard/funding/Funding.astro' });
      if (command === 'dev') {
        // Don't watch the test data: every save would make Astro rebuild its list of pages.
        updateConfig({ vite: { server: { watch: { ignored: [(file) => file.startsWith(FOLDER)] } } } });
      }
    },
    // Saves what you click in the test version. This hook only runs in `npm run dev`.
    'astro:server:setup': ({ server }) => fundingStorage(server),
  },
};

export default defineConfig({
  site: 'https://sambastreet.charity',
  integrations: [privateDashboard],
});
