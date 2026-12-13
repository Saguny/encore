export type ChangelogEntry = {
  version: string;
  summary: string;
  date: string;
  added?: string[];
  changed?: string[];
  removed?: string[];
};

export const changelogData: ChangelogEntry[] = [
  {
    version: '0.3.0',
    date: '15.12.2026',
    summary: 'Added profile logic, dynamic titles & more...',
    added: [
      'a fuckton of shit damn'
    ]
  },
  {
    version: '0.2.0',
    date: '04.12.2026',
    summary: 'Header Cleanup & Menu Improvements',
    added: [
      'Show Logging & Full CRUD Loop: Create, view, edit, and delete concert entries (/log, /log/:id, /log/:id/edit) with headlining and supporting artists, show titles, dates, venues, reviews, ratings, favorite moments, merch items, and cost breakdowns.',
      'Curated Theme Engine: Added 18 curated dark and light color themes with live UI previews, instant theme caching via localStorage, and an optional manual color builder toggle in Settings.',
      'Gateway Overlay & Sneak-Peek Access: Implemented unified login and registration with email provider autocomplete, plus public read-only previews on detail pages for logged-out visitors.',
      'Responsive Navigation & Studio Info: Added a mobile-friendly navigation menu, an early structural preview of the social Feed, and the About page featuring OFF-BY-ONE.',
    ]
  },
  {
    version: '0.1.0',
    date: '02.12.2026',
    summary: 'Initial Alpha Release',
    added: [
      'Show Logging & Full CRUD Loop: Create, view, edit, and delete concert entries (/log, /log/:id, /log/:id/edit) with headlining and supporting artists, show titles, dates, venues, reviews, ratings, favorite moments, merch items, and cost breakdowns.',
      'Curated Theme Engine: Added 18 curated dark and light color themes with live UI previews, instant theme caching via localStorage, and an optional manual color builder toggle in Settings.',
      'Gateway Overlay & Sneak-Peek Access: Implemented unified login and registration with email provider autocomplete, plus public read-only previews on detail pages for logged-out visitors.',
      'Responsive Navigation & Studio Info: Added a mobile-friendly navigation menu, an early structural preview of the social Feed, and the About page featuring OFF-BY-ONE.',
    ]
  },
];