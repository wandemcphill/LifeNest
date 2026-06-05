import type { AppProps } from 'next/app';
import { AdminAuthProvider, AdminRouteGuard, type GuardedAdminPage } from '../modules/auth/admin-auth';

type AdminAppProps = AppProps & {
  Component: GuardedAdminPage;
};

export default function AdminApp({ Component, pageProps }: AdminAppProps) {
  return (
    <AdminAuthProvider>
      <AdminRouteGuard Component={Component}>
        <Component {...pageProps} />
      </AdminRouteGuard>
    </AdminAuthProvider>
  );
}
