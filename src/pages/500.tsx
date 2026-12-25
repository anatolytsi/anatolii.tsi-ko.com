import Head from 'next/head';

import { StatusSheet } from '@/components/common/StatusSheet';

/** Built at build time, so it reads no data: no email link here (the address lives in the database). */
export default function ServerError() {
  return (
    <>
      <Head><title>Something went wrong · Anatolii Tsirkunenko</title></Head>
      <StatusSheet meta="Error 500" title="Something went wrong" links={[
        { href: '/', label: 'Home' },
        { href: '/resume', label: 'CV' },
      ]}>
        The server hit an error on this page. Try again in a minute.
      </StatusSheet>
    </>
  );
}
