type SessionState = {
  isRevoked: boolean;
  expiresAt: Date;
  user: { isActive: boolean; deletionScheduledFor: Date | null };
};

export function isSessionUsable<T extends SessionState>(session: T | null, now = new Date()): session is T {
  return Boolean(
    session &&
    !session.isRevoked &&
    session.expiresAt > now &&
    session.user.isActive &&
    !session.user.deletionScheduledFor,
  );
}
