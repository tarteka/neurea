import {
  InstanceOriginMismatchError,
  type InstanceOriginRepository,
} from '../domain/instance-origin.ts';

export async function ensureInstanceOrigin(
  repository: InstanceOriginRepository,
  configured: string,
): Promise<void> {
  const pinned = await repository.pin(configured);
  if (pinned !== configured) {
    throw new InstanceOriginMismatchError(pinned, configured);
  }
}
