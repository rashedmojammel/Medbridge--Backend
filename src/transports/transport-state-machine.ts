import { TransportStatus } from '../auth/user-role.enum';

const TRANSITIONS: Record<TransportStatus, TransportStatus[]> = {
  [TransportStatus.REQUESTED]: [
    TransportStatus.ASSIGNED,
    TransportStatus.ACCEPTED,
    TransportStatus.CANCELLED,
  ],
  [TransportStatus.ASSIGNED]: [
    TransportStatus.ACCEPTED,
    TransportStatus.REJECTED,
    TransportStatus.CANCELLED,
  ],
  [TransportStatus.ACCEPTED]: [
    TransportStatus.PICKUP_CONFIRMED,
    TransportStatus.IN_TRANSIT,
    TransportStatus.CANCELLED,
  ],
  [TransportStatus.PICKUP_CONFIRMED]: [
    TransportStatus.IN_TRANSIT,
    TransportStatus.ARRIVED,
    TransportStatus.CANCELLED,
  ],
  [TransportStatus.IN_TRANSIT]: [TransportStatus.ARRIVED, TransportStatus.CANCELLED],
  [TransportStatus.ARRIVED]: [TransportStatus.COMPLETED, TransportStatus.CANCELLED],
  [TransportStatus.REJECTED]: [TransportStatus.REQUESTED, TransportStatus.CANCELLED],
  [TransportStatus.COMPLETED]: [],
  [TransportStatus.CANCELLED]: [],
};

export function assertTransportTransition(from: TransportStatus, to: TransportStatus) {
  if (from === to) return;
  if (!(TRANSITIONS[from] ?? []).includes(to)) {
    throw new Error(
      `Cannot move transport from ${from.replace(/_/g, ' ')} to ${to.replace(/_/g, ' ')}`,
    );
  }
}
