/**
 * Home page copy (reviews/ui-design.md §4). Plain text, all in one object: the defaults shown until the admin saves
 * the home page, after which the same shape comes from the database (src/lib/home-content.ts). The CV lives on /resume.
 */

/** The meta description of the home page (search results, link previews). */
export const SITE_DESCRIPTION = 'Anatolii Tsirkunenko works on cellular modem software at Apple in Munich. Before that, battery management ' +
  'systems at LION Smart. CV, projects and contact.';

/** The line under the name when the CV data has no title and no current job (src/lib/current-role.ts): no employer, it may have changed. */
export const ROLE_FALLBACK: { title: string; at?: string } = { title: 'Cellular Software Engineer' };

/** Icons a stored card may still name. The page no longer draws them; old records stay valid. */
export const HOME_ICON_KEYS = ['code', 'microchip', 'tower', 'bolt'] as const;

/** One thing in the list "Where my code has run". */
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
  headline: 'I write software for Apple’s cellular modem.',
  intro:
    'Before that I worked on battery management systems at LION Smart, where I led a team of five, and volunteered on ' +
    'TUM’s hyperloop team.',
  techLine: '',
  alsoLine: 'Also a Fischertechnik toy factory, pellet boilers, the lights in a car and a window opener.',
  beyondWork: 'Photography, which I used to do professionally. Table tennis, billiards and learning languages.',
  beyondPhoto: '',
  contactLine: '',
  cards: [
    card(0, {
      title: 'A cellular modem',
      place: 'Apple, since 2023',
      text: 'I analyze modem traces and fix bugs across Layer 1, in C. I also developed two verification frameworks for ' +
        'Layers 1 and 2, in C and Python.',
    }),
    card(1, {
      title: 'Batteries',
      place: 'LION Smart, 2020 – 2023',
      text: 'I developed battery management software and its architecture, in C on S32K chips with an RTOS.',
    }),
    card(2, {
      title: 'A hyperloop pod',
      place: 'TUM Hyperloop, volunteer, 2019 – 2022',
      text: 'I wrote firmware for the controller that levitates the pod, and for its battery management system. It ran on ' +
        'Infineon XMC4800 and STM32 chips and used EtherCAT.',
    }),
    card(3, {
      title: 'A physics simulation',
      place: 'Master’s thesis at TUM, 2021 – 2022',
      text: 'A framework that simulates IoT devices inside OpenFOAM, in near real time.',
      linkLabel: 'Related paper, IEEE COINS 2023',
      link: 'https://ieeexplore.ieee.org/abstract/document/10189326',
    }),
    card(4, {
      title: 'A cafe’s HVAC, twice',
      place: '2019 and 2022',
      text: 'The first version had a display, a knob and an ATmega328P. In 2022 I replaced all three with a Raspberry Pi ' +
        'Zero and a web page.',
      linkLabel: 'Web page code on GitHub',
      link: 'https://github.com/anatolytsi/rpi-react-hvac',
    }),
    card(5, {
      title: 'This website',
      place: 'Since 2023',
      text: 'It holds my CV and makes the PDF from it. I built it with Next.js and MongoDB.',
      linkLabel: 'Source code',
      link: 'https://github.com/anatolytsi/anatolii.tsi-ko.com',
    }),
  ],
};
