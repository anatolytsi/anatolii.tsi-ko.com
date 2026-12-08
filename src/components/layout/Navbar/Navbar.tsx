import { useState } from "react";
import { useRouter } from "next/router";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";

import styles from './Navbar.module.scss';

const MENU_LIST = [
  { text: "Home", href: "/" },
  { text: "CV", href: "/resume" },
];

// The login link appears after a few clicks on the bar: there is no public sign-in entry point.
const LOGIN_CLICKS = 5;

const Navbar = () => {
  const { data: session } = useSession();
  const [clickCounter, setClickCounter] = useState(0);
  const router = useRouter();

  return (
    <header className={styles.header} onClick={() => setClickCounter((n) => n + 1)}>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" className={styles.name}>Anatolii Tsirkunenko</Link>
        <div className={styles.list}>
          {MENU_LIST.map((menu) => (
            <Link
              key={menu.href}
              href={menu.href}
              className={styles.item}
              aria-current={menu.href === router.pathname ? 'page' : undefined}
            >
              {menu.text}
            </Link>
          ))}
          {session ? (
            <button type="button" className={styles.item} onClick={() => { signOut(); }}>Log out</button>
          ) : clickCounter > LOGIN_CLICKS ? (
            <Link href="/api/auth/signin" className={styles.item}>Log in</Link>
          ) : null}
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
