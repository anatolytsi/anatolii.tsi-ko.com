import '@/styles/globals.scss'
import type { AppProps } from 'next/app'
import { SessionProvider } from 'next-auth/react';
import { Layout } from '@/components/layout'
import Script from 'next/script';

export default function App({ 
  Component, 
  pageProps: { session, ...pageProps }
}: AppProps) {
  return (
    <>
      {/* <!-- Global site tag (gtag.js) - Google Analytics --> */}
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=G-7H48CHEZ6F"
        strategy="afterInteractive"
      />
      <Script src="/ga-init.js" strategy="afterInteractive" />
      <SessionProvider session={session}>
        <Layout hasPortfolio={pageProps.hasPortfolio === true}>
          <Component {...pageProps} />
        </Layout>
      </SessionProvider>
    </>
  )
}
