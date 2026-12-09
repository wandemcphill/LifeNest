import type { AppProps } from 'next/app';
import Head from 'next/head';
import '../styles/globals.css';
import { AdminAuthProvider, AdminRouteGuard, type GuardedAdminPage } from '../modules/auth/admin-auth';

type AdminAppProps = AppProps & {
  Component: GuardedAdminPage;
};

export default function AdminApp({ Component, pageProps }: AdminAppProps) {
  return (
    <>
      <Head>
        <title>LifeNest Operations Console</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <AdminAuthProvider>
        <AdminRouteGuard Component={Component}>
          <Component {...pageProps} />
        </AdminRouteGuard>
      </AdminAuthProvider>
    </>
  );
}
