import Link from "next/link";
import { SankalpLogo } from "@/components/SankalpLogo";

export function Footer() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)] py-8 sm:py-10 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10">
        <div className="grid grid-cols-2 gap-6 sm:gap-8 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <SankalpLogo size={44} />
            <p className="mt-2 sm:mt-2.5 text-[13px] sm:text-[14px] leading-relaxed text-[var(--muted)]">
              Your private reading desk. Upload PDF, EPUB, and TXT books, browse your 3D oak
              shelf, and read in quiet focus.
            </p>
          </div>

          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
              Product
            </p>
            <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
              <li><a href="#features" className="hover:text-[var(--text)]">Features</a></li>
              <li><a href="#pricing" className="hover:text-[var(--text)]">Pricing</a></li>
              <li><a href="#faq" className="hover:text-[var(--text)]">FAQ</a></li>
              <li><Link href="/dashboard" className="hover:text-[var(--text)]">Open Reading Desk</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
              Company
            </p>
            <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
              <li><a href="#how" className="hover:text-[var(--text)]">How it works</a></li>
              <li><a href="#shelf" className="hover:text-[var(--text)]">Interactive shelf</a></li>
              <li><Link href="/dashboard" className="hover:text-[var(--text)]">Daily goals</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
              Legal &amp; Support
            </p>
            <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
              <li><Link href="/privacy" className="hover:text-[var(--text)]">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-[var(--text)]">Terms of Service</Link></li>
              <li>
                <a href="mailto:sankalpreader03@gmail.com" className="hover:text-[var(--text)]">
                  sankalpreader03@gmail.com
                </a>
              </li>
              <li><Link href="/dashboard?section=settings" className="hover:text-[var(--text)]">Account &amp; Data Export</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-[var(--border)] pt-6 text-[13px] text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Sankalp Reader. All rights reserved.</p>
          <p>Your files stay private and are never used to train AI.</p>
        </div>
      </div>
    </footer>
  );
}
