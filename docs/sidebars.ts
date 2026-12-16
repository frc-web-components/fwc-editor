import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  guide: [
    'guide/index',
    'guide/getting-started',
    {
      type: 'category',
      label: 'Working in the editor',
      collapsed: false,
      items: ['guide/projects', 'guide/editing-code', 'guide/previewing-components', 'guide/sources', 'guide/packages'],
    },
    {
      type: 'category',
      label: 'Sharing your dashboard',
      collapsed: false,
      items: ['guide/exporting', 'guide/robot-tab'],
    },
    'guide/desktop-app',
    'guide/troubleshooting',
  ],
  dashboards: [
    'dashboards/index',
    'dashboards/templates',
    'dashboards/first-dashboard',
    'dashboards/networktables',
    'dashboards/mock-data',
    'dashboards/components',
    {
      type: 'category',
      label: 'Hooks',
      collapsed: false,
      items: [
        'dashboards/hooks/index',
        'dashboards/hooks/tuning',
        'dashboards/hooks/commands',
        'dashboards/hooks/robot-status',
        'dashboards/hooks/field-and-cameras',
      ],
    },
    {
      type: 'category',
      label: 'Topics',
      collapsed: false,
      items: ['dashboards/field', 'dashboards/commands', 'dashboards/charts', 'dashboards/simulator', 'dashboards/styling'],
    },
    'dashboards/outside-the-editor',
  ],
};

export default sidebars;
