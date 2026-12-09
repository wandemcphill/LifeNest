import { Head, Html, Main, NextScript } from 'next/document';

const faviconSvg =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23143B2B'/%3E%3Cpath d='M9 21V11h3v7h5v3H9zm10-10h4v10h-4V11z' fill='%23F4F6F3'/%3E%3C/svg%3E";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta name="theme-color" content="#143B2B" />
        <link rel="icon" href={faviconSvg} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
