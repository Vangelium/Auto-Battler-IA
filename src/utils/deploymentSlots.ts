export type DeploymentSlotId = string | null;

export const DEPLOYMENT_SLOTS_STORAGE_KEY = 'vivero_deployment_slots';

export interface DeploymentSlotStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserStorage(): DeploymentSlotStorageLike | undefined {
  try {
    return (globalThis as typeof globalThis & { localStorage?: DeploymentSlotStorageLike }).localStorage;
  } catch {
    return undefined;
  }
}

export function normalizeDeploymentSlots(
  value: unknown,
  knownRobotIds: Iterable<string>,
  slotCount: number,
): DeploymentSlotId[] {
  const knownIds = new Set(knownRobotIds);
  const seenIds = new Set<string>();
  const raw = Array.isArray(value) ? value : [];

  return Array.from({ length: slotCount }, (_, index) => {
    const candidate = raw[index];
    if (typeof candidate !== 'string') return null;
    if (!knownIds.has(candidate) || seenIds.has(candidate)) return null;
    seenIds.add(candidate);
    return candidate;
  });
}

export function readDeploymentSlots(
  storage: DeploymentSlotStorageLike | undefined,
  knownRobotIds: Iterable<string>,
  slotCount: number,
): DeploymentSlotId[] {
  try {
    const raw = storage?.getItem(DEPLOYMENT_SLOTS_STORAGE_KEY);
    return normalizeDeploymentSlots(raw ? JSON.parse(raw) : [], knownRobotIds, slotCount);
  } catch {
    return normalizeDeploymentSlots([], knownRobotIds, slotCount);
  }
}

export function readBrowserDeploymentSlots(
  knownRobotIds: Iterable<string>,
  slotCount: number,
): DeploymentSlotId[] {
  return readDeploymentSlots(getBrowserStorage(), knownRobotIds, slotCount);
}

export function writeDeploymentSlots(
  slots: DeploymentSlotId[],
  storage: DeploymentSlotStorageLike | undefined = getBrowserStorage(),
): void {
  try {
    storage?.setItem(DEPLOYMENT_SLOTS_STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // Persistence failure should never block deployment.
  }
}
