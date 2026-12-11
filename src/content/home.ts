/**
 * Home page copy (reviews/ui-design.md §4). Plain text, all in one object: no admin editor exists for it yet, and a
 * later one can supply the same shape from the database. The CV lives on /resume.
 */

/** The meta description of the home page (search results, link previews). */
export const SITE_DESCRIPTION = 'Embedded and cellular software engineer in Munich. CV, work and contact.';

/** The line under the name when the CV data has no title: role, then employer and city. */
export const ROLE_FALLBACK = { title: 'Cellular software engineer', at: 'Apple · Munich' };

/** The icons a "What I work on" card can name (the component maps each key to a drawing). */
export type HomeIconKey = 'code' | 'microchip' | 'tower' | 'bolt';

export type HomeContent = {
  intro: string;
  /** A short list of technologies under the intro; not shown when empty. */
  techLine: string;
  beyondWork: string;
  contactLine: string;
  /** A link shows only when both `linkLabel` and an http(s) `link` are set. */
  cards: { title: string; text: string; icon: HomeIconKey; linkLabel: string; link: string }[];
};

export const DEFAULT_HOME_CONTENT: HomeContent = {
  intro:
    'I write software that runs close to the hardware: today the cellular modem at Apple, before that battery ' +
    'management systems. I like taking a product all the way from circuit board to web UI.',
  techLine: '',
  beyondWork:
    'Away from the keyboard I take photos, tinker with devices and play a bit of table tennis and billiards. ' +
    'I also keep learning languages.',
  contactLine: 'Email is the quickest way to reach me.',
  cards: [
    {
      icon: 'tower',
      title: 'Cellular modem software',
      text: 'Layer 1 software and modem trace analysis at Apple, plus two verification frameworks for Layer 1 and ' +
        'Layer 2, in C and Python.',
      linkLabel: '',
      link: '',
    },
    {
      icon: 'microchip',
      title: 'Embedded firmware',
      text: 'Battery management firmware on NXP S32K under an RTOS at LION Smart, developed under a V-Model process. ' +
        'Levitation and battery firmware for the TUM Hyperloop pod.',
      linkLabel: '',
      link: '',
    },
    {
      icon: 'code',
      title: 'Hardware to web',
      text: "A cafe's HVAC controller: ATmega firmware, later a Flask API and a React UI. " +
        'This site: Next.js and MongoDB, with a CV editor and PDF export.',
      linkLabel: '',
      link: '',
    },
  ],
};
