import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)] py-10">
      <div className="mx-auto w-[82%] max-w-[1600px] max-[860px]:w-full max-[860px]:px-5">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-serif text-lg font-semibold text-[var(--text)]">Sankalp Reader</p>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--muted)]">
              Your private reading desk. Read your own books, keep your notes, remember more.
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
              <li><Link href="/dashboard" className="hover:text-[var(--text)]">Open Study Desk</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
              Company
            </p>
            <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
              <li><a href="#" className="hover:text-[var(--text)]">About</a></li>
              <li><a href="#" className="hover:text-[var(--text)]">Contact</a></li>
              <li><a href="#" className="hover:text-[var(--text)]">Changelog</a></li>
            </ul>
          </div>

          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--eyebrow)]">
              Legal
            </p>
            <ul className="mt-3 space-y-2 text-[14px] text-[var(--muted)]">
              <li><a href="#" className="hover:text-[var(--text)]">Terms of Service</a></li>
              <li><a href="#" className="hover:text-[var(--text)]">Privacy Policy</a></li>
              <li><a href="#" className="hover:text-[var(--text)]">Copyright takedown</a></li>
              <li><Link href="/settings" className="hover:text-[var(--text)]">Delete my data</Link></li>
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
