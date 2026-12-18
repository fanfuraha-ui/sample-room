// Demo data: one Kenyan exporter, one US buyer, three styles.
// Measurements are typical size-M / size-32 values for these garment types,
// not a real customer's tech pack. Used by the app in demo mode, by
// scripts/make-garments.mjs to shape the models and by scripts/build-seed-sql.mjs.

export const SEED = {
  exporter: {
    id: 'exp-rva',
    name: 'Rift Valley Apparel EPZ Ltd',
    town: 'Athi River EPZ, Machakos',
    country: 'Kenya',
    contact_name: 'Wanjiru Kamau',
    contact_role: 'Merchandiser',
    email: 'merch@riftvalley-apparel.example',
    whatsapp: '+254 700 000 101',
  },
  buyer: {
    name: 'Dana Ortiz',
    company: 'Harbor & Pine Supply Co. (US)',
    email: 'dana@harborpine.example',
    whatsapp: '+1 555 010 0199',
  },
  artist: { name: 'Brian Otieno', role: '3D artist' },

  styles: [
    {
      id: 'sty-t101',
      code: 'KTX-T101',
      name: "Men's crew neck tee",
      season: 'SS27',
      category: 'Knit top',
      base_size: 'M',
      size_range: 'S-XXL',
      fabric: '100% combed cotton single jersey, 180 g/m², enzyme washed',
      fabric_kind: 'jersey',
      colors: [
        { code: 'HGR', name: 'Heather grey', hex: '#a9aaa8', pantone: '17-4402 TCX' },
        { code: 'NVY', name: 'Midnight navy', hex: '#222c45', pantone: '19-4024 TCX' },
        { code: 'ACA', name: 'Acacia olive', hex: '#6c6a3d', pantone: '18-0527 TCX' },
        { code: 'TER', name: 'Terracotta', hex: '#b0543a', pantone: '18-1340 TCX' },
      ],
      trims: [
        '1x1 rib neckband, self colour, 2 cm finished',
        'Woven main label at centre back neck',
        'Heat-transfer size and care print, no sewn care label',
        'Twill shoulder tape, natural',
      ],
      construction: [
        'Neckband: 4-thread overlock, coverstitch topstitch 6 mm',
        'Shoulder: overlock with twill tape',
        'Sleeve and bottom hem: 2-needle coverstitch, 2 cm',
        'Side seams: 4-thread overlock, tubular body not accepted',
      ],
      spec: [
        { code: 'CHEST', label: 'Chest width', how: '2.5 cm below armhole, flat', spec_cm: 52, tol: 1 },
        { code: 'HPS_LEN', label: 'Body length from HPS', how: 'High point shoulder to hem', spec_cm: 72, tol: 1 },
        { code: 'SHOULDER', label: 'Shoulder width', how: 'Seam to seam', spec_cm: 46, tol: 1 },
        { code: 'SLV_LEN', label: 'Sleeve length', how: 'Shoulder point to hem', spec_cm: 21, tol: 0.5 },
        { code: 'SLV_OPEN', label: 'Sleeve opening', how: 'Flat, at hem', spec_cm: 17, tol: 0.5 },
        { code: 'ARMHOLE', label: 'Armhole straight', how: 'Shoulder point to underarm', spec_cm: 23, tol: 0.7 },
        { code: 'HEM', label: 'Bottom width', how: 'Flat, at hem', spec_cm: 52, tol: 1 },
        { code: 'NECK_W', label: 'Neck width', how: 'Seam to seam', spec_cm: 18, tol: 0.5 },
        { code: 'NECK_DROP_F', label: 'Front neck drop', how: 'HPS line to seam', spec_cm: 9, tol: 0.5 },
      ],
    },
    {
      id: 'sty-p220',
      code: 'KTX-P220',
      name: "Men's slim chino",
      season: 'SS27',
      category: 'Woven bottom',
      base_size: '32',
      size_range: '28-40',
      fabric: '98% cotton 2% elastane 3/1 twill, 260 g/m², peached',
      fabric_kind: 'twill',
      colors: [
        { code: 'KHK', name: 'Khaki', hex: '#b7a17a', pantone: '15-1217 TCX' },
        { code: 'NVY', name: 'Dark navy', hex: '#262f45', pantone: '19-3921 TCX' },
        { code: 'CHR', name: 'Charcoal', hex: '#3e3f41', pantone: '19-0201 TCX' },
        { code: 'OLV', name: 'Field olive', hex: '#5e6243', pantone: '18-0515 TCX' },
      ],
      trims: [
        'Metal YKK zip, 15 cm, antique brass',
        '4-hole corozo button, 24L, tonal',
        'Pocketing: 65/35 poly-cotton, 110 g/m², white',
        'Woven back patch label, right back pocket',
      ],
      construction: [
        'Waistband: 4 cm, two-piece with centre back seam',
        'Five belt loops, 1 cm wide',
        'Slant front pockets, double welt back pockets',
        'Pressed front crease, blind-stitched hem 3 cm',
      ],
      spec: [
        { code: 'WAIST', label: 'Waist, relaxed', how: 'Top edge, flat', spec_cm: 41, tol: 1 },
        { code: 'HIP', label: 'Hip', how: '9 cm above crotch, flat', spec_cm: 51, tol: 1 },
        { code: 'F_RISE', label: 'Front rise', how: 'Crotch to top of waistband', spec_cm: 27, tol: 0.5 },
        { code: 'INSEAM', label: 'Inseam', how: 'Crotch to hem', spec_cm: 81, tol: 1 },
        { code: 'THIGH', label: 'Thigh', how: '2.5 cm below crotch, flat', spec_cm: 31, tol: 0.7 },
        { code: 'KNEE', label: 'Knee', how: 'Halfway down inseam, flat', spec_cm: 21, tol: 0.5 },
        { code: 'LEG_OPEN', label: 'Leg opening', how: 'Flat, at hem', spec_cm: 17.5, tol: 0.5 },
      ],
    },
    {
      id: 'sty-k050',
      code: 'KTX-K050',
      name: "Kids' piqué polo",
      season: 'AW27',
      category: 'Knit top',
      base_size: '8Y',
      size_range: '4Y-14Y',
      fabric: '100% cotton piqué, 200 g/m²',
      fabric_kind: 'pique',
      colors: [
        { code: 'WHT', name: 'Optic white', hex: '#f1f0ea', pantone: '11-0601 TCX' },
        { code: 'SKY', name: 'Sky blue', hex: '#8fb5d6', pantone: '14-4122 TCX' },
      ],
      trims: ['Flat-knit collar and cuffs', '2 tonal buttons, 14L'],
      construction: ['2-button placket, 11 cm', 'Side vents 4 cm'],
      spec: [
        { code: 'CHEST', label: 'Chest width', how: '2.5 cm below armhole, flat', spec_cm: 40, tol: 1 },
        { code: 'HPS_LEN', label: 'Body length from HPS', how: 'High point shoulder to hem', spec_cm: 54, tol: 1 },
        { code: 'SLV_LEN', label: 'Sleeve length', how: 'Shoulder point to hem', spec_cm: 14, tol: 0.5 },
      ],
    },
  ],

  // Version history: the model file, who built it, and what the 3D tool reported.
  assets: [
    { id: 'ast-t101-1', style_id: 'sty-t101', version: 1, model: 'tee-v1', source_tool: 'Blender 4.2 (procedural block)', note: 'First sample from tech pack rev A', created_at: '2026-12-08T09:20:00Z' },
    { id: 'ast-t101-2', style_id: 'sty-t101', version: 2, model: 'tee-v2', source_tool: 'Blender 4.2 (procedural block)', note: 'Front neck drop corrected to 9 cm per buyer comment', created_at: '2026-12-12T07:45:00Z' },
    { id: 'ast-p220-1', style_id: 'sty-p220', version: 1, model: 'trousers-v1', source_tool: 'Blender 4.2 (procedural block)', note: 'First sample from tech pack rev A', created_at: '2026-12-15T11:05:00Z' },
  ],

  // Audit trail. Every status change is a row; the latest row is the style's status.
  events: [
    { style_id: 'sty-t101', to: 'draft', actor: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-05T08:10:00Z', note: 'Tech pack uploaded' },
    { style_id: 'sty-t101', to: 'sent', asset: 'ast-t101-1', actor: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-08T10:02:00Z', note: 'Review link sent to Dana Ortiz' },
    { style_id: 'sty-t101', to: 'changes_requested', asset: 'ast-t101-1', actor: 'Dana Ortiz', role: 'buyer', at: '2026-12-09T15:41:00Z', note: 'Neck too deep, see pin 1' },
    { style_id: 'sty-t101', to: 'sent', asset: 'ast-t101-2', actor: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-12T08:30:00Z', note: 'Version 2 sent' },
    { style_id: 'sty-p220', to: 'draft', actor: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-11T12:00:00Z', note: 'Tech pack uploaded' },
    { style_id: 'sty-p220', to: 'sent', asset: 'ast-p220-1', actor: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-15T12:20:00Z', note: 'Review link sent to Dana Ortiz' },
    { style_id: 'sty-k050', to: 'draft', actor: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-17T09:00:00Z', note: 'Tech pack uploaded, waiting for 3D' },
  ],

  links: [
    { token: 'demo-tee', style_id: 'sty-t101', created_at: '2026-12-08T10:02:00Z' },
    { token: 'demo-chino', style_id: 'sty-p220', created_at: '2026-12-15T12:20:00Z' },
  ],

  comments: [
    { id: 'c1', style_id: 'sty-t101', asset_id: 'ast-t101-1', author: 'Dana Ortiz', role: 'buyer', at: '2026-12-09T15:38:00Z',
      body: 'Front neck looks deeper than our block. Spec says 9 cm, callout shows 10.5. Please raise it.', pin: { p: [0.0, 0.64, 0.115], n: [0, 0.3, 0.95] } },
    { id: 'c2', style_id: 'sty-t101', asset_id: 'ast-t101-1', author: 'Wanjiru Kamau', role: 'exporter', at: '2026-12-10T06:55:00Z',
      body: 'Agreed, our pattern had the old neck. Brian is updating the model today.', reply_to: 'c1' },
    { id: 'c3', style_id: 'sty-t101', asset_id: 'ast-t101-2', author: 'Brian Otieno', role: 'artist', at: '2026-12-12T07:50:00Z',
      body: 'v2: front neck drop now 9.0 cm. Rib width unchanged at 2 cm.', pin: { p: [0.0, 0.655, 0.112], n: [0, 0.3, 0.95] } },
    { id: 'c4', style_id: 'sty-p220', asset_id: 'ast-p220-1', author: 'Dana Ortiz', role: 'buyer', at: '2026-12-16T14:12:00Z',
      body: 'Love the colour range. Is the crease permanent (resin) or pressed only?', pin: { p: [0.098, 0.45, 0.077], n: [0, 0, 1] } },
  ],

  notifications: [
    { style_id: 'sty-t101', event: 'shared', channel: 'email', to: 'dana@harborpine.example', at: '2026-12-08T10:02:05Z' },
    { style_id: 'sty-t101', event: 'commented', channel: 'whatsapp', to: '+254 700 000 101', at: '2026-12-09T15:38:04Z' },
    { style_id: 'sty-t101', event: 'changes_requested', channel: 'whatsapp', to: '+254 700 000 101', at: '2026-12-09T15:41:03Z' },
    { style_id: 'sty-t101', event: 'shared', channel: 'email', to: 'dana@harborpine.example', at: '2026-12-12T08:30:04Z' },
    { style_id: 'sty-p220', event: 'shared', channel: 'email', to: 'dana@harborpine.example', at: '2026-12-15T12:20:06Z' },
    { style_id: 'sty-p220', event: 'commented', channel: 'whatsapp', to: '+254 700 000 101', at: '2026-12-16T14:12:05Z' },
  ],
};
