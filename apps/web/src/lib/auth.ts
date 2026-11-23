import { accessOf, type AccessSubject, type WorkspaceHomePath } from '@ocop/shared';

export { getSession, setSession, useSession } from '../stores/session-store';

export function homeFor(
  user: AccessSubject | null | undefined,
  registrantPath: '/my/products' | '/my/products/new' = '/my/products',
): WorkspaceHomePath {
  return accessOf(user, { registrantHome: registrantPath }).homePath;
}

const utf8Encoder = new TextEncoder();

export function validatePasswordBytes(password: string): void {
  if (utf8Encoder.encode(password).length > 72) {
    throw new Error(
      'Mật khẩu tối đa 72 byte UTF-8 (tiếng Việt có dấu chiếm nhiều byte hơn ký tự không dấu).',
    );
  }
}
