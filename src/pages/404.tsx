import Head from 'next/head';

import { StatusSheet } from '@/components/common/StatusSheet';

export default function NotFound() {
  return (
    <>
      <Head><title>Page not found · Anatolii Tsirkunenko</title></Head>
      <StatusSheet meta="Error 404" title="Page not found" links={[
        { href: '/', label: 'Home' },
        { href: '/resume', label: 'CV' },
      ]}>
        There is no page at this address.
      </StatusSheet>
    </>
  );
}
