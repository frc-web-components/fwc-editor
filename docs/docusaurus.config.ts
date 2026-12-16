import { themes as prismThemes } from 'prism-react-renderer';
import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import liveExamples, { LIVE_STATIC_DIR } from './live/plugin';

// Where the site is served from. Set DOCS_URL and DOCS_BASE_URL when building for a
// sub-path, for example the editor's GitHub Pages site:
//   DOCS_URL=https://frc-web-components.github.io DOCS_BASE_URL=/fwc-editor/docs/ npm run build
const url = process.env.DOCS_URL ?? 'https://frc-web-components.github.io';
const baseUrl = process.env.DOCS_BASE_URL ?? '/fwc-editor-docs/';

const config: Config = {
  title: 'FWC Editor',
  tagline: 'Build FRC robot dashboards with React, in the browser or on the desktop, with no internet needed.',
  favicon: 'img/favicon.svg',

  url,
  baseUrl,
  trailingSlash: true,

  organizationName: 'frc-web-components',
  projectName: 'fwc-editor',

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    hooks: { onBrokenMarkdownLinks: 'throw' },
  },

  // LIVE_STATIC_DIR has the sandbox the live examples run in. liveExamples makes it.
  staticDirectories: ['static', LIVE_STATIC_DIR],
  plugins: [liveExamples],

  i18n: { defaultLocale: 'en', locales: ['en'] },

  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          editUrl: 'https://github.com/frc-web-components/fwc-editor/tree/main/docs/',
        },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      } satisfies Preset.Options,
    ],
  ],

  themes: [
    [
      // Search that's built into the site, so it works offline. Hosted search services
      // need the internet, which teams at an event often don't have.
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        docsRouteBasePath: '/',
        indexBlog: false,
        highlightSearchTermsOnTargetPage: true,
      },
    ],
  ],

  themeConfig: {
    image: 'img/screenshots/workbench.png',
    colorMode: { defaultMode: 'dark', respectPrefersColorScheme: true },
    navbar: {
      title: 'FWC Editor',
      logo: { alt: 'FWC Editor', src: 'img/favicon.svg' },
      items: [
        { type: 'docSidebar', sidebarId: 'guide', position: 'left', label: 'Using the editor' },
        { type: 'docSidebar', sidebarId: 'dashboards', position: 'left', label: 'Building dashboards' },
        { href: 'https://frc-web-components.github.io/fwc-editor/', label: 'Open the editor', position: 'right' },
        { href: 'https://github.com/frc-web-components/fwc-editor', label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Docs',
          items: [
            { label: 'Getting started', to: '/guide/getting-started/' },
            { label: 'Your first dashboard', to: '/dashboards/first-dashboard/' },
            { label: 'Putting a dashboard on the robot', to: '/guide/robot-tab/' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'GitHub', href: 'https://github.com/frc-web-components/fwc-editor' },
            { label: '@frc-web-components/react on npm', href: 'https://www.npmjs.com/package/@frc-web-components/react' },
          ],
        },
      ],
      copyright: 'FWC Editor is MIT licensed. Built with Docusaurus.',
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.vsDark,
      additionalLanguages: ['java', 'groovy', 'bash', 'json'],
    },
    tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
  } satisfies Preset.ThemeConfig,
};

export default config;
