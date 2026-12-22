import { Injectable } from '@angular/core';
import { ListDetail, ListSummary } from './list-service';
import { LogEntryDetail } from './log-service';
import { SearchResult } from './search-service';

export type SampleArtist = {
  id: number;
  name: string;
  type: 'Band' | 'Solo';
  country: string;
  genres: string[];
  disambiguation?: string;
  image?: string | null;
  bio: string;
};

@Injectable({
  providedIn: 'root',
})
export class SampleDataService {
  /** Auf false setzen, um Sample-Daten komplett zu deaktivieren */
  enabled = false;

  readonly artists: SampleArtist[] = [
    {
      id: 201,
      name: 'Spiritbox',
      type: 'Band',
      country: 'CA',
      genres: ['Modern Metal', 'Metalcore', 'Progressive Metal'],
      disambiguation: 'Canadian metal band',
      image: null,
      bio: 'Kanadische Modern-Metal-Band rund um Courtney LaPlante und Mike Stringer.',
    },
    {
      id: 202,
      name: 'Loathe',
      type: 'Band',
      country: 'GB',
      genres: ['Metalcore', 'Shoegaze', 'Experimental Metal'],
      disambiguation: 'Liverpool metal band',
      image: null,
      bio: 'Band aus Liverpool, bekannt für wuchtige Riffs und atmosphärische Übergänge.',
    },
    {
      id: 203,
      name: 'Architects',
      type: 'Band',
      country: 'GB',
      genres: ['Metalcore', 'Alternative Metal'],
      disambiguation: 'Brighton metalcore band',
      image: null,
      bio: 'Britische Metalcore-Formation mit großen Refrain-Hooks und tightem Live-Set.',
    },
    {
      id: 204,
      name: 'Knock Loose',
      type: 'Band',
      country: 'US',
      genres: ['Hardcore', 'Metalcore'],
      disambiguation: 'Kentucky hardcore/metalcore band',
      image: null,
      bio: 'Kompromissloser Hardcore- und Metalcore-Act mit hoher Pit-Intensität.',
    },
    {
      id: 205,
      name: 'Gojira',
      type: 'Band',
      country: 'FR',
      genres: ['Groove Metal', 'Technical Death Metal', 'Progressive Metal'],
      disambiguation: 'French metal band',
      image: null,
      bio: 'Französische Metal-Band mit präzisen Rhythmen, Riffs und großen Festival-Shows.',
    },
  ];

  readonly shows: LogEntryDetail[] = [
    {
      id: 9001,
      user_id: 1,
      type: 'show',
      name: 'Tsunami Sea European Tour',
      venue: 'Palladium',
      city: 'Cologne',
      country: 'DE',
      date_start: '2026-10-14',
      date_end: null,
      time_start: '20:00:00',
      time_end: null,
      rating: 9,
      notes: 'Glasklarer Mix und extrem druckvolle Breakdowns. Loathe als Support hat direkt gezündet.',
      favorite_moment: 'Circle Pit beim Finale mit voller Halle',
      tags: ['metalcore', 'modern-metal', 'live'],
      price: 54,
      currency: 'EUR',
      ticket_tier: 'Standing Floor',
      travel_cost: 16,
      other_cost: 8,
      merch: [{ item: 'Tour Hoodie', price: 65 }],
      snapshot_url: null,
      photos: [],
      created_at: '2026-10-15T18:20:00Z',
      user: {
        id: 1,
        username: 'lennmaster',
        display_name: 'Lennmaster',
        avatar_url: null,
      },
      artists: [
        { id: 201, name: 'Spiritbox', role: 'headliner' },
        { id: 202, name: 'Loathe', role: 'support' },
      ],
      headliners: [{ id: 201, name: 'Spiritbox', role: 'headliner' }],
      supports: [{ id: 202, name: 'Loathe', role: 'support' }],
      headliner_names: ['Spiritbox'],
      support_names: ['Loathe'],
    },
    {
      id: 9002,
      user_id: 1,
      type: 'festival',
      name: 'Summer Breeze Open Air',
      venue: 'Flugplatz Dinkelsbühl',
      city: 'Dinkelsbühl',
      country: 'DE',
      date_start: '2026-08-12',
      date_end: '2026-08-15',
      time_start: '15:30:00',
      time_end: null,
      rating: 10,
      notes: 'Vier Tage Metal pur – Gojira am späten Abend im Regen war unvergesslich.',
      favorite_moment: 'Stranded & Silvera im strömenden Regen',
      tags: ['festival', 'groove-metal', 'metalcore'],
      price: 219,
      currency: 'EUR',
      ticket_tier: 'Festival Pass',
      travel_cost: 55,
      other_cost: 30,
      merch: [{ item: 'Festival Longsleeve', price: 40 }],
      snapshot_url: null,
      photos: [],
      created_at: '2026-08-16T11:10:00Z',
      user: {
        id: 1,
        username: 'lennmaster',
        display_name: 'Lennmaster',
        avatar_url: null,
      },
      artists: [
        { id: 205, name: 'Gojira', role: 'headliner' },
        { id: 203, name: 'Architects', role: 'headliner' },
        { id: 204, name: 'Knock Loose', role: 'support' },
      ],
      headliners: [
        { id: 205, name: 'Gojira', role: 'headliner' },
        { id: 203, name: 'Architects', role: 'headliner' },
      ],
      supports: [{ id: 204, name: 'Knock Loose', role: 'support' }],
      headliner_names: ['Gojira', 'Architects'],
      support_names: ['Knock Loose'],
    },
    {
      id: 9003,
      user_id: 1,
      type: 'show',
      name: 'You Won’t Go Before You’re Supposed To Tour',
      venue: 'Live Music Hall',
      city: 'Cologne',
      country: 'DE',
      date_start: '2026-11-19',
      date_end: null,
      time_start: '20:30:00',
      time_end: null,
      rating: 8,
      notes: 'Kompromissloses Set, die Crowd war ab dem ersten Riff komplett eskaliert.',
      favorite_moment: 'Counting Worms mit Barrikaden-Crowd-Surfern',
      tags: ['hardcore', 'metalcore', 'pit'],
      price: 41,
      currency: 'EUR',
      ticket_tier: 'General Admission',
      travel_cost: 12,
      other_cost: 5,
      merch: [],
      snapshot_url: null,
      photos: [],
      created_at: '2026-11-20T09:45:00Z',
      user: {
        id: 1,
        username: 'lennmaster',
        display_name: 'Lennmaster',
        avatar_url: null,
      },
      artists: [{ id: 204, name: 'Knock Loose', role: 'headliner' }],
      headliners: [{ id: 204, name: 'Knock Loose', role: 'headliner' }],
      supports: [],
      headliner_names: ['Knock Loose'],
      support_names: [],
    },
  ];

  readonly listDetails: ListDetail[] = [
    {
      id: 8001,
      type: 'log',
      title: 'Best Metal Shows & Festivals 2026',
      description: 'Top-Konzerte und Festivals aus dem Metal-Kalender',
      is_ranked: true,
      visibility: 'public',
      featured: true,
      user: {
        id: 1,
        username: 'lennmaster',
        avatar_url: null,
      },
      preview: [],
      item_count: 3,
      created_at: '2026-08-17T14:00:00Z',
      updated_at: '2026-11-20T10:30:00Z',
      artists: [],
      logs: this.shows.map((s) => ({
        id: s.id,
        type: s.type === 'festival' ? 'festival' : 'show',
        name: s.name,
        venue: s.venue ?? null,
        city: s.city,
        country: s.country,
        date_start: s.date_start,
        rating: s.rating ?? null,
        snapshot_url: s.snapshot_url ?? null,
        user: {
          id: s.user?.id ?? 1,
          username: s.user?.username ?? 'lennmaster',
          avatar_url: s.user?.avatar_url ?? null,
        },
        artists: [
          ...(s.headliner_names ?? []),
          ...(s.support_names ?? []),
        ],
      })),
    },
    {
      id: 8002,
      type: 'artist',
      title: 'Heavy Rotation Metal Acts',
      description: 'Bands mit den stärksten Live-Sets',
      is_ranked: false,
      visibility: 'public',
      featured: false,
      user: {
        id: 1,
        username: 'lennmaster',
        avatar_url: null,
      },
      preview: [],
      item_count: 5,
      created_at: '2026-09-01T16:15:00Z',
      updated_at: '2026-11-20T11:00:00Z',
      artists: this.artists.map((a) => ({
        id: a.id,
        name: a.name,
        image: a.image ?? null,
      })),
      logs: [],
    },
  ];

  get listSummaries(): ListSummary[] {
    return this.listDetails.map(({ artists, logs, ...summary }) => summary);
  }

  getArtistById(artistId: number): SampleArtist | undefined {
    return this.artists.find((a) => a.id === artistId);
  }

  searchArtists(query: string): SampleArtist[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return this.artists.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.genres.some((g) => g.toLowerCase().includes(q)) ||
        a.country.toLowerCase().includes(q)
    );
  }

  getSearchResults(term: string): SearchResult[] {
    const q = term.trim().toLowerCase();
    if (!q) return [];

    const showResults: SearchResult[] = this.shows
      .filter((s: any) => {
        const artistMatch = Array.isArray(s.artists)
          ? s.artists.some((a: any) => String(a?.name ?? a).toLowerCase().includes(q))
          : false;
        return (
          String(s.name ?? '').toLowerCase().includes(q) ||
          String(s.city ?? '').toLowerCase().includes(q) ||
          String(s.venue ?? '').toLowerCase().includes(q) ||
          artistMatch
        );
      })
      .map((s: any) => ({
        type: 'show',
        title: s.name,
        description: [s.venue, s.city, s.date_start].filter(Boolean).join(' · '),
        link: `/log/${s.id}`,
      }));

    const artistResults: SearchResult[] = this.searchArtists(q).map((a) => ({
      type: 'artist',
      title: a.name,
      description: [a.type, a.country, ...a.genres].filter(Boolean).join(' · '),
      link: `/artist/${a.id}`,
    }));

    const listResults: SearchResult[] = this.listSummaries
      .filter(
        (l: any) =>
          String(l.title ?? '').toLowerCase().includes(q) ||
          String(l.description ?? '').toLowerCase().includes(q)
      )
      .map((l: any) => ({
        type: 'list',
        title: l.title,
        description: l.description || 'List',
        link: `/list/${l.id}`,
      }));

    return [...showResults, ...artistResults, ...listResults];
  }
}