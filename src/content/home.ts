import { faCode, faMicrochip, faTowerCell, type IconDef } from '@/components/common/icons';

/**
 * Home page copy (reviews/ui-design.md §4, draft wording from the v7 prototype). Plain text: it is not stored in
 * the database because no admin editor exists for it. Each "What I work on" item adds detail the intro does not have.
 */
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
