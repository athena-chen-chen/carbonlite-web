import { Link } from 'react-router-dom';

const bookDemoHref = 'mailto:carbonliteai@gmail.com?subject=CarbonLite Demo Request';
const pilotWaitlistHref = 'mailto:carbonliteai@gmail.com?subject=CarbonLite Pilot Waitlist';

const audience = [
  'Canadian SMEs preparing Scope 1 and Scope 2 emissions summaries',
  'Sustainability and environmental consultants',
  'Operations/admin teams handling invoices and utility data',
];

const demoAreas = [
  'Uploading invoices, utility bills, and spreadsheets',
  'Reviewing extracted activity data',
  'Calculating emissions with traceable factors',
  'Exporting report-ready summaries',
];

const waitlistAreas = [
  'your reporting workflow needs',
  'the document types you work with',
  'pain points in your current manual process',
  'when you would like to start',
];

function PilotList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-lg shadow-slate-200/50">
      <h2 className="text-xl font-bold text-slate-950">{title}</h2>
      <ul className="mt-5 space-y-3 text-sm leading-6 text-slate-600">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PilotPage() {
  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f8fafc_0%,#ffffff_42%,#f0fdf4_100%)] text-slate-900">
      <header className="border-b border-slate-200/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3 text-left">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-sm font-bold text-white shadow-lg shadow-emerald-200">
              CL
            </span>
            <span>
              <span className="block text-base font-bold tracking-tight">CarbonLite</span>
              <span className="block text-xs text-slate-500">Demo &amp; Pilot Waitlist</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:text-emerald-700"
            >
              Home
            </Link>
            <a
              href={bookDemoHref}
              className="rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-200 transition hover:-translate-y-0.5 hover:bg-emerald-700"
              style={{ color: 'white' }}
            >
              Request a Demo
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_18%_12%,rgba(16,185,129,0.18),transparent_30%),radial-gradient(circle_at_82%_20%,rgba(20,184,166,0.14),transparent_28%)]" />
          <div className="mx-auto max-w-7xl px-6 py-20 lg:py-24">
            <div className="max-w-4xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Demo requests open · Pilot waitlist
              </div>
              <h1 className="mt-7 text-5xl font-black tracking-tight text-slate-950 md:text-6xl">
                Request a CarbonLite Demo or Join the Pilot Waitlist
              </h1>
              <p className="mt-7 max-w-3xl text-lg leading-8 text-slate-600 md:text-xl">
                See how CarbonLite carbon accounting software helps Canadian SMEs and sustainability consultants turn source documents into traceable emissions data.
              </p>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600">
                We are not onboarding new pilot customers at this time. Join the waitlist and we will contact you if a future pilot opens.
              </p>

              <div className="mt-9 flex flex-wrap gap-4">
                <a
                  href={bookDemoHref}
                  className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 px-7 py-3.5 text-sm font-bold text-white shadow-xl shadow-emerald-200 transition hover:-translate-y-0.5"
                  style={{ color: 'white' }}
                >
                  Request a Demo
                </a>
                <a
                  href={pilotWaitlistHref}
                  className="rounded-2xl border border-slate-300 bg-white px-7 py-3.5 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:text-emerald-700"
                >
                  Join the Pilot Waitlist
                </a>
                <Link
                  to="/calculator"
                  className="rounded-2xl border border-slate-300 bg-white px-7 py-3.5 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:text-emerald-700"
                >
                  Try the Free Calculator
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto grid max-w-7xl gap-6 px-6 py-16 lg:grid-cols-3">
            <PilotList title="Who It Is For" items={audience} />
            <PilotList title="What the Demo Covers" items={demoAreas} />
            <PilotList title="Tell Us About" items={waitlistAreas} />
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-6 py-16">
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-r from-slate-950 to-emerald-950 p-8 text-white shadow-2xl shadow-slate-300/60 md:flex md:items-center md:justify-between md:p-10">
            <div>
              <h2 className="text-3xl font-black">See a practical emissions workflow.</h2>
              <p className="mt-4 max-w-2xl leading-8 text-slate-300">
                Request a walkthrough of the upload-to-report flow, or join the waitlist to hear about future pilot availability.
              </p>
            </div>
            <div className="mt-7 flex flex-wrap gap-3 md:mt-0">
              <a
                href={bookDemoHref}
                className="inline-flex items-center justify-center rounded-2xl bg-emerald-500 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/30 transition hover:-translate-y-0.5 hover:bg-emerald-400"
                style={{ color: 'white' }}
              >
                Request a Demo
              </a>
              <a
                href={pilotWaitlistHref}
                className="inline-flex items-center justify-center rounded-2xl border border-white/25 bg-white/10 px-7 py-3.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-white/15"
                style={{ color: 'white' }}
              >
                Join the Pilot Waitlist
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} KACH CANADA LTD.</span>
          <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Company">
            <Link to="/about" className="font-semibold text-slate-700 hover:text-emerald-700">
              About CarbonLite
            </Link>
            <Link to="/privacy" className="font-semibold text-slate-700 hover:text-emerald-700">
              Privacy Policy
            </Link>
            <Link to="/terms" className="font-semibold text-slate-700 hover:text-emerald-700">
              Terms of Use
            </Link>
            <a href="mailto:carbonliteai@gmail.com" className="font-semibold text-slate-700 hover:text-emerald-700">
              Contact Us
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
