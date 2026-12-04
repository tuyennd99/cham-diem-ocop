import { SetMetadata } from '@nestjs/common';
import type { UserKind } from '@ocop/shared';

export const USER_KINDS_KEY = 'userKinds';
export const UserKinds = (...kinds: UserKind[]) =>
  SetMetadata(USER_KINDS_KEY, kinds);
