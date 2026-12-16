import type { FieldDef } from './types';

/** Settings every widget gets, shown in the inspector's Advanced tab (like Elementor). */
export const LAYOUT_FIELDS: FieldDef[] = [
  { key: '_m', label: 'Margin (space outside)', kind: 'spacing', group: 'Layout', help: 'Top, right, bottom, left. Press 🔗 to set all four at once.' },
  { key: '_p', label: 'Padding (space inside)', kind: 'spacing', group: 'Layout' },
  {
    key: '_align',
    label: 'Horizontal position',
    kind: 'select',
    group: 'Layout',
    options: ['', 'start', 'center', 'end'],
    optionLabels: ['Default', 'Left', 'Centre', 'Right'],
    help: 'Has no effect inside a Row.',
  },
  { key: '_bg', label: 'Background colour', kind: 'color', group: 'Background & border', clearable: true },
  { key: '_bw', label: 'Border width', kind: 'number', min: 0, max: 20, group: 'Background & border' },
  { key: '_bc', label: 'Border colour', kind: 'color', group: 'Background & border', clearable: true, showIf: (p) => Number(p._bw) > 0 },
  { key: '_br', label: 'Corner radius', kind: 'number', min: 0, max: 200, group: 'Background & border', help: 'Shows when there is a background, border or shadow.' },
  {
    key: '_sh',
    label: 'Shadow',
    kind: 'select',
    group: 'Background & border',
    options: ['', 'soft', 'medium', 'strong'],
    optionLabels: ['None', 'Soft', 'Medium', 'Strong'],
  },
  {
    key: '_op',
    label: 'Opacity',
    kind: 'select',
    group: 'Background & border',
    options: ['', '90', '75', '60', '50', '35', '20'],
    optionLabels: ['100% (solid)', '90%', '75%', '60%', '50%', '35%', '20%'],
  },
];
