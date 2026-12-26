/** Studio export affordance: billing admins skip the reel wallet paywall in the UI. */
export function canAffordReelExport(
  reelBalance: number,
  reelsNeeded: number,
  billingAdmin: boolean,
): boolean {
  if (billingAdmin) return true;
  return reelBalance >= reelsNeeded;
}