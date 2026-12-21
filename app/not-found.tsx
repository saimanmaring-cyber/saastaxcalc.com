import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";

export default function NotFound() {
  return (
    <BrandPageShell>
      <h1 className="hero-title">404 – Page Not Found</h1>
      <p className="hero-sub">
        The calculator, city rate page, or 2027 compliance guide you requested
        does not exist or may have moved.
      </p>

      <section className="calc-grid" aria-label="404 Page Not Found">
        {/* Left Status & Recovery Card */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Page Unavailable</h2>
            <span className="panel-meta">HTTP 404</span>
          </div>

          <div className="panel-body">
            <div className="tax-highlight">
              <div className="tax-label">Status Code:</div>
              <div className="tax-line">
                <span className="tax-amount">404</span>
                <span className="badge badge-red">NOT FOUND</span>
              </div>
              <p className="nexus-desc" style={{ marginTop: "4px" }}>
                We couldn&apos;t match this URL to an active California SB 122
                or Colorado HB 26-1223 tool on SaaSTaxCalc.com.
              </p>
            </div>

            <div className="sub-box">
              <div className="sub-box-head">What You Can Do</div>
              <div className="nexus-body">
                <ul
                  className="link-list"
                  style={{ padding: "2px 6px 2px 18px", margin: 0 }}
                >
                  <li>
                    Double-check the address bar for spelling mistakes or
                    missing hyphens.
                  </li>
                  <li>
                    Return to the{" "}
                    <Link href="/">2027 SaaS Sales Tax Calculator</Link> to run
                    a fresh estimate.
                  </li>
                  <li>
                    Pick a verified state calculator, compliance checker, or
                    city rate page on the right.
                  </li>
                </ul>
              </div>
            </div>

            <div className="btn-row" style={{ marginTop: "auto", paddingTop: "8px" }}>
              <Link
                href="/"
                className="btn-primary"
                style={{ textDecoration: "none", textAlign: "center" }}
              >
                Go to Calculator
              </Link>
              <Link
                href="/contact/"
                className="btn-secondary"
                style={{ textDecoration: "none", textAlign: "center" }}
              >
                Report Broken Link
              </Link>
            </div>
          </div>
        </div>

        {/* Right Quick-Navigation Directory Card */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Popular 2027 Tools &amp; Cities</h2>
            <span className="panel-meta">Quick Jump</span>
          </div>

          <div className="panel-body">
            <div className="sub-box">
              <div className="sub-box-head">Core Compliance Tools</div>
              <table className="rate-table">
                <tbody>
                  <tr>
                    <td>
                      <Link href="/california-saas-sales-tax-calculator/">
                        California SaaS Sales Tax Calculator
                      </Link>
                    </td>
                    <td className="val">7.25% base + local rates</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado-saas-sales-tax-calculator/">
                        Colorado SaaS Sales Tax Calculator
                      </Link>
                    </td>
                    <td className="val">2.90% + Local</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/california-sb-122-5m-direct-pay/">
                        SB 122 — $5M Direct-Pay Checker
                      </Link>
                    </td>
                    <td className="val">&gt; $5M Rule</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado-negotiated-license-exemption/">
                        CO Negotiated License Exemption Test
                      </Link>
                    </td>
                    <td className="val">HB 26-1223</td>
                  </tr>
                  <tr className="total-row">
                    <td>
                      <Link href="/best-saas-sales-tax-software/">
                        Best SaaS Sales Tax Software (CA &amp; CO)
                      </Link>
                    </td>
                    <td className="val">2027 Guide</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="sub-box" style={{ marginBottom: 0 }}>
              <div className="sub-box-head">Flagship City Calculators</div>
              <div className="city-cols">
                <div className="city-col-left">
                  <h3>California</h3>
                  <ul>
                    <li>
                      <Link href="/california/san-francisco/">
                        San Francisco
                      </Link>{" "}
                      <span>(8.625%)</span>
                    </li>
                    <li>
                      <Link href="/california/los-angeles/">Los Angeles</Link>{" "}
                      <span>sample only</span>
                    </li>
                    <li>
                      <Link href="/california/san-jose/">San Jose</Link>{" "}
                      <span>(10.00%)</span>
                    </li>
                    <li>
                      <Link href="/california/oakland/">Oakland</Link>{" "}
                      <span>sample only</span>
                    </li>
                  </ul>
                </div>
                <div className="city-col-right">
                  <h3>Colorado</h3>
                  <ul>
                    <li>
                      <Link href="/colorado/denver/">Denver</Link>{" "}
                      <span>sample only</span>
                    </li>
                    <li>
                      <Link href="/colorado/boulder/">Boulder</Link>{" "}
                      <span>sample only</span>
                    </li>
                    <li>
                      <Link href="/colorado/colorado-springs/">
                        Colorado Springs
                      </Link>{" "}
                      <span>sample only</span>
                    </li>
                    <li>
                      <Link href="/colorado/aurora/">Aurora</Link>{" "}
                      <span>sample only</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </BrandPageShell>
  );
}
