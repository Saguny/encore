const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

const SPECIAL: Record<string, string> = {
  HK: 'Hong Kong',
  MO: 'Macao',
  XW: 'Worldwide',
  XE: 'Europe',
  XG: 'East Germany',
  XC: 'Czechoslovakia',
  SU: 'Soviet Union',
  YU: 'Yugoslavia',
  CS: 'Serbia and Montenegro',
  AN: 'Netherlands Antilles',
  TR: 'Turkey',
};

const CODES =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW';

const ALIASES: Record<string, string[]> = {
  AE: ['UAE', 'Dubai', 'Abu Dhabi'],
  BA: ['Bosnia'],
  CD: ['DR Congo'],
  CI: ['Ivory Coast'],
  CL: ['Easter Island', 'Rapa Nui'],
  CV: ['Cabo Verde'],
  CZ: ['Czech Republic'],
  ES: ['Canary Islands', 'Balearic Islands'],
  GB: ['UK', 'Great Britain', 'England', 'Scotland', 'Wales', 'Northern Ireland'],
  MK: ['Macedonia'],
  NL: ['Holland'],
  PT: ['Azores', 'Madeira'],
  SZ: ['Swaziland'],
  TL: ['East Timor'],
  TR: ['Türkiye'],
  US: ['USA', 'America', 'Hawaii', 'Alaska'],
};

export interface CountryOption {
  code: string;
  title: string;
  description?: string;
}

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’.]/g, '')
    .replace(/&/g, 'and')
    .toLowerCase();
}

const WITH_THE = new Set(['US', 'GB', 'NL', 'AE', 'PH', 'DO', 'CF', 'BS', 'GM', 'MV', 'SU', 'AN']);

export function countryName(code: string | null | undefined): string {
  const upper = (code ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return upper;
  return SPECIAL[upper] ?? names.of(upper) ?? upper;
}

export function countryNameInText(code: string | null | undefined): string {
  const name = countryName(code);
  return WITH_THE.has((code ?? '').trim().toUpperCase()) ? `the ${name}` : name;
}

const COUNTRIES = CODES.split(' ')
  .map((code) => {
    const name = countryName(code);
    return { code, name, title: `${name} (${code})`, aliases: ALIASES[code] ?? [] };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'en'));

export function findCountry(text: string): string | null {
  const q = plain(text.trim());
  if (!q) return null;
  const match =
    COUNTRIES.find((c) => plain(c.code) === q) ??
    COUNTRIES.find((c) => [c.name, c.title, ...c.aliases].some((term) => plain(term) === q));
  return match?.code ?? null;
}

export function searchCountries(query: string): CountryOption[] {
  const q = plain(query.trim());
  if (!q) return [];
  const exact = findCountry(query);

  return COUNTRIES.flatMap((c) => {
    const name = plain(c.name);
    const alias = c.aliases.find((a) => plain(a).startsWith(q));
    const rank = c.code === exact ? 0 : name.startsWith(q) ? 1 : alias ? 2 : name.includes(q) ? 3 : null;
    if (rank === null) return [];
    const description = alias && !name.includes(q) ? alias : undefined;
    return [{ rank, option: { code: c.code, title: c.title, description } }];
  })
    .sort((a, b) => a.rank - b.rank)
    .map((hit) => hit.option);
}
