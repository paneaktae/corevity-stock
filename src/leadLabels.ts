import type { LeadSource, LostReason } from '../shared/schemas';
import { t } from './i18n';

const sourceNames: Record<LeadSource, string> = {
  INSTAGRAM: 'Instagram',
  TIKTOK: 'TikTok',
  FACEBOOK: 'Facebook / Lead Ads',
  MESSENGER: 'Messenger',
  LINE: 'LINE',
  WEBSITE: 'Website',
  EMAIL: 'Email',
  PHONE: 'Phone',
  WALK_IN: 'Walk-in / showroom',
  REFERRAL: 'Referral',
  OTHER: 'Other',
};
const lostReasonNames: Record<LostReason, string> = {
  PRICE: 'Price too high',
  CONDITION: 'Equipment condition',
  COMPETITOR: 'Bought from a competitor',
  NO_BUDGET: 'No budget',
  NO_RESPONSE: 'Stopped responding',
  TIMING: 'Not ready yet',
  NOT_AVAILABLE: 'Equipment not available',
  OTHER: 'Other',
};

export const leadSourceLabel = (source: LeadSource | '') =>
  source ? t(sourceNames[source]) : t('Source not recorded');
export const lostReasonLabel = (reason: LostReason | '') =>
  reason ? t(lostReasonNames[reason]) : t('Reason not recorded');
