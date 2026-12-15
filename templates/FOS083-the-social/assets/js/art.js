// The Social (FOS083) drawings: the ground-floor plan (the pub's signature), the upstairs Workshop,
// a street map of Kelham Island and a nonic pint glass filled to a beer's colour.
// Every drawing is decorative (aria-hidden); the buttons and text beside them carry the meaning.
import { esc } from '../../../../shared/js/format.js';
import { img } from '../../../../shared/js/media.js';

/** A photo from data/media.json, or nothing. */
export function photo(media, id, opts = {}) {
  const item = media.find((m) => m.id === id);
  return item ? img(item, opts) : '';
}

/* ---------- beer colour: SRM (Standard Reference Method) to an RGB swatch ---------- */
const SRM = ['#FFE699', '#FFD878', '#FFCA5A', '#FFBF42', '#FBB123', '#F8A600', '#F39C00', '#EA8F00', '#E58500', '#DE7C00',
  '#D77200', '#CF6900', '#CB6200', '#C35900', '#BB5100', '#B54C00', '#B04500', '#A63E00', '#A13700', '#9B3200',
  '#952D00', '#8E2900', '#882300', '#821E00', '#7B1A00', '#771900', '#701400', '#6A0E00', '#660D00', '#5E0B00',
  '#5A0A02', '#600903', '#520907', '#4C0505', '#470606', '#440607', '#3F0708', '#3B0607', '#3A070B', '#36080A'];
export const srmColor = (srm) => SRM[Math.max(1, Math.min(40, Math.round(srm))) - 1];

/** A nonic pint glass filled with the beer's colour and a head of foam. */
export function pintSvg(srm, { title = '' } = {}) {
  const c = srmColor(srm);
  const foam = srm > 25 ? '#E9D9B8' : '#FBF6EA';
  return `<svg class="pint" viewBox="0 0 40 64" aria-hidden="true"${title ? ` data-title="${esc(title)}"` : ''}>
    <path d="M6 4h28l-2 14 1.6 4.5L31 60H9L6.4 22.5 8 18z" fill="${c}"/>
    <path d="M6 4h28l-.9 6.5H6.9z" fill="${foam}"/>
    <path d="M6 4h28l-2 14 1.6 4.5L31 60H9L6.4 22.5 8 18z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12 16v36" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

/* ---------- the plan ---------- */
const round = (x, y, seats = 4) => {
  const chairs = Array.from({ length: seats }, (_, i) => {
    const a = (Math.PI * 2 * i) / seats + Math.PI / 4;
    return `<circle class="plan__chair" cx="${(x + Math.cos(a) * 21).toFixed(1)}" cy="${(y + Math.sin(a) * 21).toFixed(1)}" r="5"/>`;
  }).join('');
  return `${chairs}<circle class="plan__table" cx="${x}" cy="${y}" r="13"/>`;
};
const square = (x, y, w = 46, h = 30) => `<path class="plan__chair-line" d="M${x + 8} ${y - 7}h${w - 16}M${x + 8} ${y + h + 7}h${w - 16}"/><rect class="plan__table" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`;
const bench = (x, y) => `<path class="plan__chair-line" d="M${x} ${y - 8}h74M${x} ${y + 30}h74"/><rect class="plan__table" x="${x}" y="${y}" width="74" height="22" rx="2"/>`;

/**
 * Ground floor of the pub, 1000 × 640. Each bookable part is a <g data-plan-area="id">.
 * `labels` maps area ids to names; `extra` adds the Workshop stairs note.
 */
export function planSvg({ labels = {}, workshop = false } = {}) {
  const L = (id, fallback) => esc(labels[id] || fallback);
  return `<svg class="plan" viewBox="0 0 1000 640" aria-hidden="true" focusable="false">
  <defs>
    <pattern id="plan-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v8" class="plan__hatch"/></pattern>
  </defs>
  <!-- the yard (outside, behind the pub) -->
  <g class="plan__area" data-plan-area="yard">
    <rect class="plan__zone plan__zone--out" x="40" y="40" width="590" height="150"/>
    <path class="plan__festoon" d="M60 66q46 22 92 0t92 0 92 0 92 0 92 0 92 0"/>
    ${[90, 250, 410].map((x) => bench(x, 104) + bench(x, 152)).join('')}
    <text class="plan__label" x="612" y="140" text-anchor="end">${L('yard', 'The yard')}</text>
    <text class="plan__note" x="612" y="164" text-anchor="end">covered · heated</text>
  </g>
  <!-- back of house -->
  <rect class="plan__back" x="630" y="40" width="330" height="150" fill="url(#plan-hatch)"/>
  <text class="plan__muted" x="795" y="112" text-anchor="middle">Kitchen</text>
  <text class="plan__muted" x="795" y="132" text-anchor="middle">and cellar</text>

  <!-- the snug -->
  <g class="plan__area" data-plan-area="snug">
    <rect class="plan__zone" x="40" y="190" width="260" height="210"/>
    <rect class="plan__fire" x="40" y="250" width="16" height="80"/>
    <path class="plan__flame" d="M48 280c6-8 2-14 0-18 7 5 9 12 5 18 3-1 5-4 5-7 3 6 0 13-6 14-6-1-8-4-4-7z"/>
    ${round(110, 250)}${round(200, 250)}${round(110, 340)}${round(200, 340)}
    <text class="plan__label" x="170" y="388" text-anchor="middle">${L('snug', 'The snug')}</text>
  </g>

  <!-- the bar -->
  <g class="plan__area" data-plan-area="bar">
    <rect class="plan__zone" x="300" y="190" width="330" height="370"/>
    <path class="plan__counter" d="M330 222h270v92h-34v-58H330z"/>
    <g class="plan__pumps">${[360, 392, 424, 456, 488, 520].map((x) => `<circle cx="${x}" cy="239" r="4"/>`).join('')}</g>
    ${round(350, 350, 3)}${round(430, 350, 3)}${round(520, 380, 4)}${round(350, 440, 3)}${round(430, 440, 3)}${round(350, 515, 2)}${round(520, 480, 4)}
    <text class="plan__label" x="465" y="300" text-anchor="middle">${L('bar', 'The bar')}</text>
  </g>

  <!-- the dining room -->
  <g class="plan__area" data-plan-area="dining">
    <rect class="plan__zone" x="630" y="190" width="330" height="370"/>
    ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => square(668 + c * 96, 238 + r * 98)).join('')).join('')}
    <text class="plan__label" x="795" y="545" text-anchor="middle">${L('dining', 'The dining room')}</text>
  </g>

  <!-- entrance, stairs, loos -->
  <rect class="plan__back" x="40" y="400" width="260" height="160"/>
  <g class="plan__stairs${workshop ? ' is-lit' : ''}" data-plan-area="${workshop ? 'workshop' : ''}">${Array.from({ length: 7 }, (_, i) => `<path d="M60 ${418 + i * 12}h90"/>`).join('')}<path class="plan__arrow" d="M105 500v-80m-8 10 8-10 8 10"/></g>
  <text class="plan__muted" x="105" y="526" text-anchor="middle">Up to</text>
  <text class="plan__muted" x="105" y="544" text-anchor="middle">the Workshop</text>
  <text class="plan__muted" x="236" y="436" text-anchor="middle">Loos</text>

  <!-- walls -->
  <path class="plan__wall" d="M40 190V560h330m60 0h530V40H630v150M630 190H40"/>
  <path class="plan__wall plan__wall--in" d="M300 190v80m0 60v70H40m260 0v160M630 190v120m0 70v180"/>
  <path class="plan__door" d="M370 560a60 60 0 0 1 60-60"/>
  <path class="plan__street" d="M0 600H1000"/>
  <text class="plan__street-name" x="680" y="628">GREEN LANE</text>
  <text class="plan__muted" x="400" y="590" text-anchor="middle">Way in</text>
</svg>`;
}

/** The Workshop, upstairs: one long table, its own bar, windows on Green Lane. */
export function workshopSvg() {
  const chairs = Array.from({ length: 20 }, (_, i) => `<circle class="plan__chair" cx="${150 + i * 34}" cy="138" r="6"/><circle class="plan__chair" cx="${150 + i * 34}" cy="214" r="6"/>`).join('');
  return `<svg class="plan plan--upstairs" viewBox="0 0 1000 330" aria-hidden="true" focusable="false">
  <g class="plan__area is-active" data-plan-area="workshop">
    <rect class="plan__zone" x="40" y="40" width="920" height="250"/>
    ${chairs}
    <rect class="plan__table" x="130" y="150" width="680" height="52" rx="3"/>
    <path class="plan__counter" d="M870 80v170"/>
    <text class="plan__label" x="470" y="100" text-anchor="middle">The Workshop</text>
    <text class="plan__note" x="470" y="270" text-anchor="middle">one long table for 40 · own bar</text>
  </g>
  <path class="plan__wall" d="M40 40h920v250H40z"/>
  <path class="plan__window" d="M120 290h120M300 290h120M480 290h120M660 290h120"/>
  <text class="plan__muted" x="900" y="72" text-anchor="middle">Bar</text>
  <text class="plan__street-name" x="680" y="318">GREEN LANE BELOW</text>
</svg>`;
}

/* ---------- Kelham Island street map ---------- */
export function mapArt() {
  return `<svg class="mapart" viewBox="0 0 600 420" role="img" aria-labelledby="map-t">
  <title id="map-t">Street map: The Social is on Green Lane in Kelham Island, between Alma Street and the River Don, five minutes' walk from Shalesmoor tram stop.</title>
  <rect width="600" height="420" class="mapart__bg"/>
  <path class="mapart__river" d="M-10 120C80 90 140 150 220 130s150-80 240-60 120 60 160 50"/>
  <text class="mapart__water" x="470" y="58">River Don</text>
  <path class="mapart__road mapart__road--main" d="M40 420L130 250 210 140"/>
  <path class="mapart__road" d="M0 300H600"/>
  <path class="mapart__road" d="M300 420V140"/>
  <path class="mapart__road" d="M120 200L560 210"/>
  <path class="mapart__road" d="M450 420L470 205"/>
  <path class="mapart__tram" d="M20 410L120 230"/>
  <text class="mapart__name" x="330" y="194">GREEN LANE</text>
  <text class="mapart__name" x="470" y="292">ALMA STREET</text>
  <text class="mapart__name" transform="translate(314 400) rotate(-90)">BALL STREET</text>
  <g class="mapart__stop" transform="translate(84 330)"><circle r="12"/><text y="4" text-anchor="middle">T</text></g>
  <text class="mapart__label" x="104" y="356">Shalesmoor tram</text>
  <g class="mapart__pin" transform="translate(400 205)"><circle r="20"/><circle r="7" class="mapart__pin-dot"/></g>
  <text class="mapart__label mapart__label--strong" x="400" y="248" text-anchor="middle">The Social</text>
  <path class="mapart__walk" d="M98 322C170 280 250 230 380 208"/>
  <text class="mapart__label" x="190" y="245">5 min walk</text>
</svg>`;
}
