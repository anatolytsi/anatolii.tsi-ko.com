/**
 * Home page copy (reviews/ui-design.md §4). Plain text, all in one object: the defaults shown until the admin saves
 * the home page, after which the same shape comes from the database (src/lib/home-content.ts). The CV lives on /resume.
 */

/** The meta description of the home page (search results, link previews). */
export const SITE_DESCRIPTION = 'Anatolii Tsirkunenko writes software: cellular modems at Apple in Munich, and before that batteries and a ' +
  'hyperloop pod.';

/** The line under the name when the CV data has no title and no current job (src/lib/current-role.ts): no employer, it may have changed. */
export const ROLE_FALLBACK: { title: string; at?: string } = { title: 'Cellular Software Engineer' };

/** Icons a stored card may still name. The page no longer draws them; old records stay valid. */
export const HOME_ICON_KEYS = ['code', 'microchip', 'tower', 'bolt'] as const;

/** One thing in the list "Where my software runs". */
export type HomeCard = {
  title: string;
  /** Where and when, in one line: "Apple, since 2023". */
  place: string;
  text: string;
  linkLabel: string;
  link: string;
  /** An uploaded image under the text; not shown when empty. */
  photoSrc: string;
  order: number;
  isVisible: boolean;
  /** Stored cards only. */
  _id?: string;
  _rev?: string;
};

export type HomeContent = {
  /** Set when the content comes from the database. */
  _id?: string;
  _rev?: string;
  /** The large sentence at the top. */
  headline: string;
  /** A paragraph under the headline; not shown when empty. */
  intro: string;
  /** A short list of technologies under the intro; not shown when empty. */
  techLine: string;
  /** The line that closes the list, before the link to the CV; not shown when empty. */
  alsoLine: string;
  beyondWork: string;
  /** An image under "Away from work"; not shown when empty. */
  beyondPhoto: string;
  /** A line above the email address; not shown when empty. */
  contactLine: string;
  /** A link shows only when both `linkLabel` and an http(s) `link` are set. */
  cards: HomeCard[];
};

const card = (order: number, fields: Pick<HomeCard, 'title' | 'place' | 'text'> & Partial<HomeCard>): HomeCard =>
  ({ linkLabel: '', link: '', photoSrc: '', isVisible: true, order, ...fields });

export const DEFAULT_HOME_CONTENT: HomeContent = {
  headline: 'I write software and take photos.',
  intro: '',
  techLine: '',
  alsoLine: 'Also a Fischertechnik toy factory, pellet boilers, the lights in a car and a window opener.',
  beyondWork:
    'I used to do photography professionally, and I’m getting back into it. Also table tennis, billiards and learning ' +
    'languages.',
  beyondPhoto: '',
  contactLine: '',
  cards: [
    card(0, {
      title: 'A cellular modem',
      place: 'Apple, since 2023',
      text: 'I work on Layer 1, the part closest to the radio. I read traces to find out what went wrong, then fix it ' +
        'in C. I also built two frameworks that verify Layers 1 and 2.',
    }),
    card(1, {
      title: 'Batteries',
      place: 'LION Smart, 2020 – 2023',
      text: 'Battery management systems, which keep a battery within safe limits. I worked on the architecture, wrote ' +
        'the software in C and led a team of five.',
    }),
    card(2, {
      title: 'A hyperloop pod',
      place: 'TUM Hyperloop, volunteer, 2019 – 2022',
      text: 'The pod levitates. I wrote the firmware for the controller that keeps it in the air, and for its battery ' +
        'management system.',
    }),
    card(3, {
      title: 'A physics simulation',
      place: 'Master’s thesis at TUM, 2021 – 2022',
      text: 'A framework for running simulated IoT devices inside a physics simulation, in near real time.',
      linkLabel: 'Related paper, IEEE COINS 2023',
      link: 'https://ieeexplore.ieee.org/abstract/document/10189326',
    }),
    card(4, {
      title: 'A cafe’s HVAC, twice',
      place: '2019 and 2022',
      text: 'It reads the temperatures and controls the valves. The first version had a display and a knob. Three years ' +
        'later I replaced them with a Raspberry Pi and a web page.',
      linkLabel: 'Web page code on GitHub',
      link: 'https://github.com/anatolytsi/rpi-react-hvac',
    }),
    card(5, {
      title: 'This website',
      place: 'Since 2023',
      text: 'I edit my CV here in the browser, and the site makes the PDF from it.',
      linkLabel: 'Source code',
      link: 'https://github.com/anatolytsi/anatolii.tsi-ko.com',
    }),
  ],
};
