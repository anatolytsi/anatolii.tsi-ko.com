import type { Db } from 'mongodb';

import { DEFAULT_HOME_CONTENT, type HomeCard, type HomeContent } from '@/content/home';
import { sanitizePersistedRecords } from '@/lib/record-validation';
import type { Audience } from '@/lib/resume-data';

const LIMIT = 500;
const MAX_TIME_MS = 5000;

// A stored record may lack fields (or hold ones the sanitizer dropped): the page needs every one. A record from before
// the headline existed gets the default one; a saved empty headline stays empty.
const NO_TEXT = { headline: DEFAULT_HOME_CONTENT.headline, intro: '', techLine: '', alsoLine: '', beyondWork: '', contactLine: '', beyondPhoto: '' };
const NO_CARD = { place: '', text: '', linkLabel: '', link: '', photoSrc: '', order: 0, isVisible: false } as const;

/**
 * The home page's texts and cards. Until the admin has saved them (no `homeContent` record) these are the defaults,
 * and stored cards are ignored. The public audience gets visible cards only.
 */
export const loadHomeContent = async (db: Db, { audience }: { audience: Audience }): Promise<HomeContent> => {
  const stored = await db.collection('homeContent').findOne({}, { maxTimeMS: MAX_TIME_MS });
  const [record] = sanitizePersistedRecords('homeContent', stored ? [stored] : []);
  if (!record) return DEFAULT_HOME_CONTENT;
  const isPublic = audience === 'public';
  const documents = await db.collection('homeCards')
    .find(isPublic ? { isVisible: true } : {}).limit(LIMIT).maxTimeMS(MAX_TIME_MS).toArray();
  const cards: HomeCard[] = sanitizePersistedRecords('homeCards', documents)
    .map((card) => ({ ...NO_CARD, ...card }))
    .filter((card) => !isPublic || card.isVisible)
    .sort((a, b) => a.order - b.order);
  return { ...NO_TEXT, ...record, cards };
};
