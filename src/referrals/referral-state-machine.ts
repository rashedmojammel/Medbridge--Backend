import { BadRequestException } from '@nestjs/common';
import { ReferralStatus } from '../auth/user-role.enum';

/**
 * Explicit lifecycle rules. Keeping this in one place means controllers, the
 * legacy PATCH endpoint and any future scheduler cannot invent a transition
 * that skips the receiving facility or the patient hand-over.
 */
const TRANSITIONS: Record<ReferralStatus, ReferralStatus[]> = {
  [ReferralStatus.PENDING]: [
    ReferralStatus.UNDER_REVIEW,
    ReferralStatus.ACKNOWLEDGED,
    ReferralStatus.ACCEPTED,
    ReferralStatus.REJECTED,
    ReferralStatus.COMPLETED,
    ReferralStatus.CANCELLED,
    ReferralStatus.EXPIRED,
  ],
  [ReferralStatus.CREATED]: [ReferralStatus.SENT, ReferralStatus.CANCELLED],
  [ReferralStatus.SENT]: [
    ReferralStatus.UNDER_REVIEW,
    ReferralStatus.ACCEPTED,
    ReferralStatus.REJECTED,
    ReferralStatus.CANCELLED,
    ReferralStatus.EXPIRED,
  ],
  [ReferralStatus.ACKNOWLEDGED]: [
    ReferralStatus.UNDER_REVIEW,
    ReferralStatus.ACCEPTED,
    ReferralStatus.REJECTED,
    ReferralStatus.AWAITING_TRANSPORT,
    ReferralStatus.AWAITING_ARRIVAL,
    ReferralStatus.COMPLETED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.UNDER_REVIEW]: [
    ReferralStatus.ACCEPTED,
    ReferralStatus.REJECTED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.ACCEPTED]: [
    ReferralStatus.AWAITING_TRANSPORT,
    ReferralStatus.AWAITING_ARRIVAL,
    ReferralStatus.ARRIVED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.AWAITING_TRANSPORT]: [
    ReferralStatus.TRANSPORT_ASSIGNED,
    ReferralStatus.AWAITING_ARRIVAL,
    ReferralStatus.ARRIVED,
    ReferralStatus.NO_SHOW,
    ReferralStatus.TRANSPORT_CANCELLED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.AWAITING_ARRIVAL]: [
    ReferralStatus.ARRIVED,
    ReferralStatus.NO_SHOW,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.TRANSPORT_ASSIGNED]: [
    ReferralStatus.PICKED_UP,
    ReferralStatus.IN_TRANSIT,
    ReferralStatus.ARRIVED,
    ReferralStatus.TRANSPORT_CANCELLED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.PICKED_UP]: [
    ReferralStatus.IN_TRANSIT,
    ReferralStatus.ARRIVED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.IN_TRANSIT]: [ReferralStatus.ARRIVED, ReferralStatus.CANCELLED],
  [ReferralStatus.ARRIVED]: [
    ReferralStatus.UNDER_CARE,
    ReferralStatus.COMPLETED,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.UNDER_CARE]: [ReferralStatus.COMPLETED, ReferralStatus.CANCELLED],
  [ReferralStatus.COMPLETED]: [],
  [ReferralStatus.REJECTED]: [],
  [ReferralStatus.CANCELLED]: [],
  [ReferralStatus.EXPIRED]: [],
  [ReferralStatus.TRANSPORT_CANCELLED]: [
    ReferralStatus.AWAITING_TRANSPORT,
    ReferralStatus.CANCELLED,
  ],
  [ReferralStatus.NO_SHOW]: [ReferralStatus.AWAITING_TRANSPORT, ReferralStatus.CANCELLED],
};

export const TERMINAL_REFERRAL_STATUSES: ReadonlySet<ReferralStatus> = new Set([
  ReferralStatus.COMPLETED,
  ReferralStatus.REJECTED,
  ReferralStatus.CANCELLED,
  ReferralStatus.EXPIRED,
]);

export function assertReferralTransition(from: ReferralStatus, to: ReferralStatus) {
  if (from === to) return;
  const allowed = TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new BadRequestException(
      `Cannot move referral from ${from.replace(/_/g, ' ')} to ${to.replace(/_/g, ' ')}`,
    );
  }
}

export function canTransition(from: ReferralStatus, to: ReferralStatus) {
  return from === to || (TRANSITIONS[from] ?? []).includes(to);
}
