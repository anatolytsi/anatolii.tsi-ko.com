import Head from 'next/head';

import { StatusSheet } from '@/components/common/StatusSheet';
import { faHome, faListAlt } from '@/components/common/icons';

export default function NotFound() {
  return (
    <>
      <Head><title>Page not found</title></Head>
      <StatusSheet meta="Error 404" title="Page not found" links={[
        { href: '/', label: 'Home', icon: faHome },
        { href: '/resume', label: 'CV', icon: faListAlt },
      ]}>
        There is nothing at this address. It may have moved.
      </StatusSheet>
    </>
  );
}
