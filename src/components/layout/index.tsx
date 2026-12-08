import type { ReactNode } from "react";
import Navbar from "./Navbar/Navbar";
import { Footer } from "./Footer";

export {
  Navbar,
  Footer
}

export function Layout({ children, hasPortfolio }: { children: ReactNode; hasPortfolio?: boolean }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Navbar hasPortfolio={hasPortfolio} />
      <main id="main" tabIndex={-1}>{children}</main>
      <Footer />
    </>
  )
}
