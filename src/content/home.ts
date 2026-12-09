import { faCode, faMicrochip, faTowerCell, type IconDef } from '@/components/common/icons';

/**
 * Home page copy (reviews/ui-design.md §4, draft wording from the v7 prototype). Plain text: it is not stored in
 * the database because no admin editor exists for it. Each "What I work on" item adds detail the intro does not have.
 * The home page is the first impression, so it does not repeat the CV: the CV lives on /resume.
 */

/** The meta description of the home page (search results, link previews). */
export const SITE_DESCRIPTION = 'Embedded and cellular software engineer in Munich. CV, work and contact.';

/** The line under the name when the CV data has no title: role · employer · city. */
export const ROLE_FALLBACK = 'Cellular software engineer · Apple · Munich';

/** "Beyond work": placeholder wording for the owner to rewrite. The interests list below it comes from the CV data. */
export const BEYOND_WORK =
  'Away from the keyboard I take photos, tinker with devices and play a bit of table tennis and billiards. ' +
  'I also keep learning languages.';
export const INTRO =
  'I write software that runs close to the hardware: today the cellular modem at Apple, before that battery ' +
  'management systems. I like taking a product all the way from circuit board to web UI.';

export const WORK_ON: { icon: IconDef; title: string; text: string }[] = [
  {
    icon: faTowerCell,
    title: 'Cellular modem software',
    text: 'Layer 1 software and modem trace analysis at Apple, plus two verification frameworks for Layer 1 and ' +
      'Layer 2, in C and Python.',
  },
  {
    icon: faMicrochip,
    title: 'Embedded firmware',
    text: 'Battery management firmware on NXP S32K under an RTOS at LION Smart, developed under a V-Model process. ' +
      'Levitation and battery firmware for the TUM Hyperloop pod.',
  },
  {
    icon: faCode,
    title: 'Hardware to web',
    text: "A cafe's HVAC controller: ATmega firmware, later a Flask API and a React UI. " +
      'This site: Next.js and MongoDB, with a CV editor and PDF export.',
  },
];
