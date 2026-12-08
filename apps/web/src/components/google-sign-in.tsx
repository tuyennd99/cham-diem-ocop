import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { useAppForm } from '@/components/form';
import { authApi } from '../api/auth';
import { GOOGLE_AUTH_INTENT, GOOGLE_SIGN_IN_PHASE } from '../constants/auth';
import { ApiError, messageOf } from '../lib/api-error';
import { homeFor, setSession } from '../lib/auth';
import {
  createGoogleCredentialHandler,
  mapGoogleExchangeError,
  resolveGoogleResultFlow,
  submitGoogleProfileFlow,
} from '../lib/auth-flows';
import { clearPendingEmail, writePendingEmail } from '../pages/auth/pending-email';
import type { GoogleInput, GoogleProfileResult, GoogleResult } from '../types/auth';
import AlertError from './alert-error';
import { FormField } from './form-field';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface GoogleIdentity {
  initialize(config: {
    client_id: string;
    nonce: string;
    callback: (response: { credential?: string }) => void;
    auto_select: boolean;
    ux_mode: 'popup';
  }): void;
  renderButton(
    element: HTMLElement,
    config: {
      type: 'standard';
      theme: 'outline';
      size: 'large';
      text: 'signin_with' | 'signup_with';
      locale: string;
      click_listener: () => void;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

let scriptPromise: Promise<GoogleIdentity> | undefined;

export async function loadGoogleIdentity(): Promise<GoogleIdentity> {
  if (window.google?.accounts.id) return window.google.accounts.id;
  if (!scriptPromise) {
    scriptPromise = new Promise<GoogleIdentity>((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(failed, 15_000);
      function failed() {
        clearTimeout(timer);
        script.remove();
        reject(new Error('Không thể tải đăng nhập Google. Kiểm tra kết nối và thử lại.'));
      }
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.google?.accounts.id) resolve(window.google.accounts.id);
        else failed();
      };
      script.onerror = failed;
      document.head.appendChild(script);
    });
  }
  try {
    return await scriptPromise;
  } catch (cause) {
    scriptPromise = undefined;
    throw cause;
  }
}

export function GoogleSignIn({ intent }: { intent: GoogleInput['intent'] }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  return clientId ? <ConfiguredGoogleSignIn clientId={clientId} intent={intent} /> : null;
}

function ConfiguredGoogleSignIn({
  clientId,
  intent,
}: {
  clientId: string;
  intent: GoogleInput['intent'];
}) {
  const navigate = useNavigate();
  const container = useRef<HTMLDivElement>(null);
  const attemptSignal = useRef<AbortSignal | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<
    (typeof GOOGLE_SIGN_IN_PHASE)[keyof typeof GOOGLE_SIGN_IN_PHASE]
  >(GOOGLE_SIGN_IN_PHASE.LOADING);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState<GoogleProfileResult | null>(null);

  async function accept(result: GoogleResult) {
    const outcome = resolveGoogleResultFlow(result, {
      clearPendingEmail,
      writePendingEmail,
      setSession,
      homeFor,
    });
    if (outcome.kind === 'profile') {
      setProfile(outcome.profile);
      profileForm.setFieldValue('fullName', outcome.suggestedName);
      return;
    }
    await navigate({
      to: outcome.to,
      ...(outcome.search ? { search: outcome.search } : {}),
    });
  }

  const profileForm = useAppForm({
    defaultValues: { fullName: '', phone: '' },
    onSubmit: async ({ value }) => {
      setError('');
      const outcome = await submitGoogleProfileFlow(profile, value, attemptSignal.current, {
        clearPendingEmail,
        writePendingEmail,
        googleRegister: authApi.googleRegister,
      });
      if (outcome.kind === 'aborted') return;
      if (outcome.kind === 'error') {
        setError(outcome.error);
        return;
      }
      if (outcome.to === '/login') {
        setProfile(null);
        setAttempt((current) => current + 1);
        toast.success(outcome.toastMessage);
        await navigate({ to: outcome.to });
        return;
      }
      await navigate({ to: outcome.to, search: outcome.search });
    },
  });

  // Invalidate the attempt during unmount before a response can update OTP state.
  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    attemptSignal.current = signal;
    setPhase(GOOGLE_SIGN_IN_PHASE.LOADING);
    async function prepare() {
      try {
        const google = await loadGoogleIdentity();
        if (signal.aborted) return;
        const { data: challenge } = await authApi.googleChallenge();
        if (signal.aborted || !container.current) return;
        const credentialHandler = createGoogleCredentialHandler({
          signal,
          onCancel: (message) => {
            setError(message);
            setPhase(GOOGLE_SIGN_IN_PHASE.ERROR);
          },
          onCredential: (credential) => {
            setPhase(GOOGLE_SIGN_IN_PHASE.POSTING);
            setError('');
            void (async () => {
              try {
                const { data } = await authApi.google({
                  challengeToken: challenge.challengeToken,
                  credential,
                  intent,
                });
                if (!signal.aborted) await accept(data);
              } catch (cause: unknown) {
                if (signal.aborted) return;
                setError(mapGoogleExchangeError(cause));
                setPhase(GOOGLE_SIGN_IN_PHASE.ERROR);
              }
            })();
          },
        });
        google.initialize({
          client_id: clientId,
          nonce: challenge.nonce,
          auto_select: false,
          ux_mode: 'popup',
          callback: (response) => {
            credentialHandler.handle(response);
          },
        });
        container.current.replaceChildren();
        google.renderButton(container.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          locale: 'vi',
          text: intent === GOOGLE_AUTH_INTENT.LOGIN ? 'signin_with' : 'signup_with',
          click_listener: () => {
            if (!signal.aborted && !credentialHandler.isUsed()) {
              setError('');
              setPhase(GOOGLE_SIGN_IN_PHASE.WAITING);
            }
          },
        });
        setPhase(GOOGLE_SIGN_IN_PHASE.READY);
      } catch (cause) {
        if (signal.aborted) return;
        setError(
          cause instanceof ApiError
            ? messageOf(cause)
            : 'Không thể tải đăng nhập Google. Kiểm tra kết nối và thử lại.',
        );
        setPhase(GOOGLE_SIGN_IN_PHASE.ERROR);
      }
    }
    void prepare();
    return () => controller.abort();
  }, [clientId, intent, attempt]);

  function restart() {
    setProfile(null);
    setError(
      phase === GOOGLE_SIGN_IN_PHASE.WAITING
        ? 'Đăng nhập Google đã bị hủy hoặc chưa hoàn tất. Bạn có thể thử lại.'
        : '',
    );
    setAttempt((value) => value + 1);
  }

  return (
    <section className='account-form' aria-label='Đăng nhập bằng Google'>
      {profile ? (
        <profileForm.Subscribe selector={(state) => state.isSubmitting}>
          {(busy) => (
            <form
              className='account-form'
              onSubmit={(event) => {
                event.preventDefault();
                if (busy) return;
                void profileForm.handleSubmit();
              }}
            >
              <p className='form-note'>
                Xác nhận tên người đăng ký hoặc đơn vị để hoàn tất đăng ký.
              </p>
              <FormField label='Email Google' htmlFor='google-profile-email'>
                <Input
                  id='google-profile-email'
                  type='email'
                  value={profile.email}
                  readOnly
                  disabled
                />
              </FormField>
              <profileForm.Field name='fullName'>
                {(field) => (
                  <FormField label='Tên người đăng ký hoặc đơn vị' htmlFor='google-profile-name'>
                    <Input
                      id='google-profile-name'
                      autoComplete='organization'
                      maxLength={255}
                      required
                      disabled={busy}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </FormField>
                )}
              </profileForm.Field>
              <profileForm.Field name='phone'>
                {(field) => (
                  <FormField
                    label='Số điện thoại'
                    optional='(không bắt buộc)'
                    htmlFor='google-profile-phone'
                  >
                    <Input
                      id='google-profile-phone'
                      type='tel'
                      autoComplete='tel'
                      maxLength={30}
                      disabled={busy}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </FormField>
                )}
              </profileForm.Field>
              <Button type='submit' loading={busy} disabled={busy}>
                {busy ? 'Đang xử lý…' : 'Hoàn tất đăng ký'}
              </Button>
              <Button type='button' variant='secondary' disabled={busy} onClick={restart}>
                Chọn lại tài khoản Google
              </Button>
            </form>
          )}
        </profileForm.Subscribe>
      ) : (
        <>
          <div
            ref={container}
            hidden={phase === GOOGLE_SIGN_IN_PHASE.LOADING || phase === GOOGLE_SIGN_IN_PHASE.ERROR}
            inert={phase === GOOGLE_SIGN_IN_PHASE.POSTING || phase === GOOGLE_SIGN_IN_PHASE.WAITING}
          />
          {phase === GOOGLE_SIGN_IN_PHASE.LOADING && (
            <p role='status'>Đang chuẩn bị đăng nhập Google…</p>
          )}
          {phase === GOOGLE_SIGN_IN_PHASE.POSTING && (
            <p role='status'>Đang xác minh tài khoản Google…</p>
          )}
          {phase === GOOGLE_SIGN_IN_PHASE.WAITING && (
            <p role='status'>
              Hoàn tất trong cửa sổ Google. Nếu đã đóng cửa sổ, chọn hủy và thử lại.
            </p>
          )}
          {(phase === GOOGLE_SIGN_IN_PHASE.WAITING || phase === GOOGLE_SIGN_IN_PHASE.ERROR) && (
            <Button type='button' variant='secondary' onClick={restart}>
              {phase === GOOGLE_SIGN_IN_PHASE.WAITING
                ? 'Hủy và thử lại'
                : 'Thử lại đăng nhập Google'}
            </Button>
          )}
        </>
      )}
      {error && <AlertError title='Không thể tiếp tục với Google' errors={[error]} />}
    </section>
  );
}
