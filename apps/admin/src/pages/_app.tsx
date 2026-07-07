import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { AdminAuthProvider, AdminRouteGuard, type GuardedAdminPage } from '../modules/auth/admin-auth';
import { ConsoleAuthProvider, ConsoleRouteGuard, type ConsolePage } from '../console/console-auth';
import { StoreAuthProvider, StoreRouteGuard, type StorePage } from '../store/store-auth';

type AdminAppProps = AppProps & {
  Component: GuardedAdminPage & ConsolePage & StorePage;
};

export default function AdminApp({ Component, pageProps }: AdminAppProps) {
  const router = useRouter();

  // The institution console is an ORG-scoped persona with its own auth and
  // guard. It lives under /console/* and must never fall under the platform
  // admin/moderator gate (and vice versa).
  if (router.pathname.startsWith('/console')) {
    return (
      <ConsoleAuthProvider>
        <ConsoleRouteGuard Component={Component}>
          <Component {...pageProps} />
        </ConsoleRouteGuard>
      </ConsoleAuthProvider>
    );
  }

  // The storefront-owner persona — any signed-in user managing their own
  // storefront(s). Not org-scoped (unlike Console); lives under /store/*.
  if (router.pathname.startsWith('/store')) {
    return (
      <StoreAuthProvider>
        <StoreRouteGuard Component={Component}>
          <Component {...pageProps} />
        </StoreRouteGuard>
      </StoreAuthProvider>
    );
  }

  return (
    <AdminAuthProvider>
      <AdminRouteGuard Component={Component}>
        <Component {...pageProps} />
      </AdminRouteGuard>
    </AdminAuthProvider>
  );
}
