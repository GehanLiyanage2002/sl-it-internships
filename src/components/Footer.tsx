import Link from "next/link";
import { BriefcaseBusiness, ShieldCheck, ExternalLink } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-sky-600 text-white">
                <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-base font-extrabold text-slate-900">
                Intern<span className="text-emerald-600">LK</span>
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              One unified portal for Sri Lankan IT undergraduates and fresh graduates to discover
              verified internships across company career sites, ATS boards, local portals, and
              LinkedIn—and apply directly on the original source.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Platform
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/" className="hover:text-emerald-600 transition-colors">
                  Browse All IT Internships
                </Link>
              </li>
              <li>
                <Link href="/submit" className="hover:text-emerald-600 transition-colors">
                  Submit a Company or Job Link
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-emerald-600 transition-colors">
                  Admin &amp; Aggregator Sync Console
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Safety &amp; Transparency
            </h2>
            <div className="mt-3 space-y-2.5 text-sm text-slate-600">
              <p className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                <span>
                  Every apply link is validated as a public HTTPS URL and community listings are
                  moderated before publishing.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <ExternalLink className="h-4 w-4 shrink-0 text-sky-600 mt-0.5" aria-hidden="true" />
                <span>
                  InternLK never collects your CV or charges fees—you always apply directly on the
                  employer&apos;s official portal.
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-100 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} InternLK. Built for Sri Lanka&apos;s tech community.</p>
          <p>Aggregating IT Internships &bull; Powered by Next.js &amp; Gemini AI</p>
        </div>
      </div>
    </footer>
  );
}
