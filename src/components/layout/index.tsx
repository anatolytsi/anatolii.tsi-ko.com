import type { ReactNode } from "react";
import Navbar from "./Navbar/Navbar";
import { Footer } from "./Footer";

export {
  Navbar,
  Footer
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Navbar />
      <main id="main" tabIndex={-1}>{children}</main>
      <Footer />
    </>
  )
}
