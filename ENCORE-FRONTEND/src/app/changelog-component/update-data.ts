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
    version: '0.4.0',
    date: 'xx.12.2026',
    summary: 'Search Update & Profile Redesign',
    added: [
      'User Profiles & Account Editing: Implemented the full core logic for viewing user profiles (/user/:username) and editing profile details, laying the foundation for an upcoming visual redesign.',
    ]
  },
  {
    version: '0.3.0',
    date: '15.12.2026',
    summary: 'User Profiles, Smart Loading States, Working Settings & Update Alerts',
    added: [
      'User Profiles & Account Editing: Implemented the full core logic for viewing user profiles (/user/:username) and editing profile details, laying the foundation for an upcoming visual redesign.',
      'Dual-Tier Loading Spinners: Added full-page vinyl loading spinners for route transitions alongside inline button spinners for asynchronous actions like saving profile changes or logging shows.',
      'Functional Settings & Reset: Activated full frontend logic for user preferences (customization mode, decimal separator, currency, and update notifications) with a one-click reset to defaults.',
      'Fullscreen Error & Confirmation Overlays: Added a blocking error overlay for unreachable pages with safe recovery navigation, plus a reusable confirmation modal for destructive actions like deleting logs or resetting data.',
      'Release Notes Alerts & Dynamic Page Titles: Added automatic update notification overlays for major and minor releases, dynamic browser tab titles across all routes, and an initial Legal page (Privacy Policy & Terms of Service).',
      'Backend Integration Ready: Connected backend endpoints and services for Curations (Lists), the Discovery algorithm, follow logic, and feed routes, ready to be wired into the upcoming frontend views.'
    ],
    changed: [
      'Changelog Redesign: Restructured the Changelog page with a Table of Contents overview and clean fieldset-based release note cards.'
    ]
  },
  {
    version: '0.2.0',
    date: '04.12.2026',
    summary: 'Fullscreen Navigation Menu, Expanded Themes & Cleaner Routing',
    added: [
      'Fullscreen Menu Overlay: Replaced the old profile submenu with a two-column navigation and account overlay featuring active route star indicators and mobile-responsive stacking.',
      'Expanded Curated Themes: Added six new curated color presets (bringing the total to 18 dark and light themes) along with improved fallback colors and secondary title styling.',
      'REST-Style Creation Routes: Standardized creation routes to /log/new and /curations/new for clearer navigation and URL structure.'
    ],
    changed: [
      'Minimalist Header & Fieldsets: Simplified the top navigation bar to core actions (Search, Log, Menu) and refined fieldset legends so they are clearly distinguishable from buttons.'
    ],
    removed: [
      'Legacy Profile Dropdown: Removed the cramped header submenu in favor of the unified global Menu overlay.'
    ]
  },
  {
    version: '0.1.0',
    date: '02.12.2026',
    summary: 'Initial Alpha Release',
    added: [
      'Show Logging & Full CRUD Loop: Create, view, edit, and delete concert entries (/log, /log/:id, /log/:id/edit) with headlining and supporting artists, show titles, dates, venues, reviews, ratings, favorite moments, merch items, and cost breakdowns.',
      'Curated Theme Engine: Added 12 initial curated dark and light color themes with live UI previews, instant theme caching via localStorage, and an optional manual color builder toggle in Settings.',
      'Gateway Overlay & Sneak-Peek Access: Implemented unified login and registration with email provider autocomplete, plus public read-only previews on detail pages for logged-out visitors.',
      'Responsive Navigation & Studio Info: Added a mobile-friendly navigation layout, an early structural preview of the social Feed, and the About page featuring OFF-BY-ONE.'
    ]
  },
];