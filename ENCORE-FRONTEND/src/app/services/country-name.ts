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

const PLACES: Record<string, string> = {
  'Easter Island': 'CL',
};

export interface CountryOption {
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

export const COUNTRIES: CountryOption[] = [
  ...CODES.split(' ').map((code) => ({ title: `${countryName(code)} (${code})` })),
  ...Object.entries(PLACES).map(([place, code]) => ({
    title: `${place} (${code})`,
    description: `Part of ${countryName(code)}`,
  })),
].sort((a, b) => a.title.localeCompare(b.title, 'en'));

export function searchCountries(query: string): CountryOption[] {
  const q = plain(query.trim());
  const rank = (title: string) => {
    const name = plain(title);
    return name.endsWith(`(${q})`) ? 0 : name.startsWith(q) ? 1 : 2;
  };
  return COUNTRIES.filter((c) => plain(c.title).includes(q)).sort((a, b) => rank(a.title) - rank(b.title));
}
