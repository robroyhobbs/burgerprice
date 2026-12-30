import Link from "next/link";

export function Footer() {
  return <footer className="colophon">
    <div className="edition">
      <div className="closing">
        <div>
          <Link className="wordmark" href="/">Burger Price Index</Link>
          <p>A weekly look at the price of a burger across US cities.</p>
          <Link href="/newsletter">Read BPI Weekly →</Link>
        </div>
        <nav aria-label="Browse markets">
          <strong>Markets</strong>
          <Link href="/cities">All cities</Link>
          <Link href="/rankings">Weekly rankings</Link>
          <Link href="/prices">Chain prices</Link>
          <Link href="/#city-showdown">Compare cities</Link>
        </nav>
        <nav aria-label="Research">
          <strong>Research</strong>
          <Link href="/history">Price history</Link>
          <Link href="/monthly">Monthly Burger CPI</Link>
          <Link href="/burger-inflation">Burger inflation</Link>
          <Link href="/about">Methodology</Link>
          <Link href="/about#data-sources">Data sources</Link>
          <a href="/data/bpi.csv" download>History · CSV ↓</a>
          <a href="/data/bpi.json">History · JSON</a>
        </nav>
        <nav aria-label="Syndication">
          <strong>Reuse</strong>
          <Link href="/press">Press room</Link>
          <Link href="/widgets">Price widgets</Link>
          <a href="/feed.xml">RSS feed</a>
          <a href="/llms.txt">Weekly text</a>
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0 ↗</a>
          <p>Credit Burger Price Index.</p>
        </nav>
      </div>
      <div className="endline"><span>© {new Date().getFullYear()} Burger Price Index</span><span>For information and entertainment. Past burger performance is no guarantee of future lunch.</span></div>
    </div>
  </footer>;
}
