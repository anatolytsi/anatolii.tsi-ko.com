import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";

import styles from './Navbar.module.scss';

const MENU_LIST = [
  { text: "Home", href: "/" },
  { text: "CV", href: "/resume" },
  { text: "Portfolio", href: "/portfolio" },
];

// The login link appears after a few clicks on the bar: there is no public sign-in entry point.
const LOGIN_CLICKS = 5;

/** hasPortfolio: a visitor sees the Portfolio link only once a project is written up; the admin always sees it. */
const Navbar = ({ hasPortfolio = false }: { hasPortfolio?: boolean }) => {
  const { data: session } = useSession();
  const [clickCounter, setClickCounter] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const router = useRouter();
  const isAdmin = session?.user?.role === 'admin';
  const items = MENU_LIST.filter((menu) => menu.href !== '/portfolio' || hasPortfolio || isAdmin);

  // A hairline under the sticky bar once the page scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ''}`} onClick={() => setClickCounter((n) => n + 1)}>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" prefetch={false} className={styles.name}>Anatolii Tsirkunenko</Link>
        <div className={styles.list}>
          {items.map((menu) => (
            <Link
              key={menu.href}
              href={menu.href}
              prefetch={false}
              className={styles.item}
              aria-current={menu.href === router.pathname ? 'page' : undefined}
            >
              {menu.text}
            </Link>
          ))}
          <a href="/resume.pdf" className={styles.item} aria-label="Download CV as PDF">PDF</a>
          {session ? (
            <button type="button" className={styles.item} onClick={() => { signOut(); }}>Log out</button>
          ) : clickCounter > LOGIN_CLICKS ? (
            <Link href="/account/login" className={styles.item}>Log in</Link>
          ) : null}
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
