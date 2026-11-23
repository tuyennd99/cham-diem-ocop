import { USER_KIND } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { requireUserKind } from '../lib/route-guards';
import { MySettingsPage } from '../pages/registrant/MySettingsPage';

export const Route = createFileRoute('/_app/my/settings')({
  beforeLoad: requireUserKind(USER_KIND.REGISTRANT),
  component: MySettingsPage,
});
