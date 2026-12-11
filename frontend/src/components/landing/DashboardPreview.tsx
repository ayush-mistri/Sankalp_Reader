export function DashboardPreview() {
  const weekBars = [
    { day: "M", h: 38, active: false },
    { day: "T", h: 56, active: false },
    { day: "W", h: 44, active: false },
    { day: "T", h: 72, active: true },
    { day: "F", h: 52, active: false },
    { day: "S", h: 34, active: false },
    { day: "S", h: 60, active: false },
  ];

  return (
    <section className="py-7 sm:py-8 border-b border-[#D3E8DA]">
      <div className="mx-auto w-[80%] max-w-[1680px] max-[860px]:w-full max-[860px]:px-5">
        <h2 className="text-center font-serif text-[24px] sm:text-[28px] font-semibold text-[#0F3D2A]">
          Your reading desk, at a glance
        </h2>

        <div className="mt-5 flex justify-center" style={{ perspective: "1500px" }}>
          <div
            className="w-full max-w-[860px] overflow-hidden rounded-[20px] border border-[#D3E8DA] bg-[#FFFFFF]"
            style={{
              transform: "rotateX(5deg)",
              boxShadow: "0 28px 60px -15px rgba(15, 61, 42, 0.22)",
            }}
          >
            {/* Browser frame */}
            <div className="flex items-center justify-between border-b border-[#D3E8DA] bg-[#F3FAF5] px-4 py-2.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-[#43C284]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#3DB278]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#14804A]" />
              </div>
              <div className="rounded-full border border-[#D3E8DA] bg-[#FFFFFF] px-4 py-0.5 text-[11px] font-medium text-[#3F6B55]">
                sankalpreader.in/home
              </div>
              <div className="w-10" />
            </div>

            {/* App layout */}
            <div className="grid sm:grid-cols-[190px_1fr]">
              {/* Dark-green sidebar */}
              <aside className="flex flex-col justify-between bg-[#083B25] p-4 text-[#FFFFFF]">
                <div>
                  <div className="flex items-center gap-2 font-serif text-sm font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#43C284]" />
                    Sankalp Reader
                  </div>

                  <ul className="mt-5 space-y-1 text-xs">
                    <li className="rounded-[8px] bg-[#14804A] px-2.5 py-1.5 font-semibold text-[#FFFFFF]">
                      Home
                    </li>
                    <li className="px-2.5 py-1.5 text-[#CFEBDA]">Library</li>
                    <li className="px-2.5 py-1.5 text-[#CFEBDA]">Notes</li>
                    <li className="px-2.5 py-1.5 text-[#CFEBDA]">Flashcards</li>
                    <li className="px-2.5 py-1.5 text-[#CFEBDA]">Stats</li>
                  </ul>
                </div>

                <div className="mt-6 rounded-[10px] bg-[#0B4A2E] p-2.5">
                  <p className="text-[11px] text-[#B4EFD0]">42 MB of 100 MB</p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#083B25]">
                    <div className="h-full w-[42%] rounded-full bg-[#43C284]" />
                  </div>
                </div>
              </aside>

              {/* Main area */}
              <div className="bg-[#FFFFFF] p-4 sm:p-5 space-y-4">
                <p className="font-serif text-lg font-semibold text-[#0F3D2A]">
                  Welcome back
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  {/* Continue reading card */}
                  <div className="rounded-[14px] border border-[#D3E8DA] bg-[#F3FAF5] p-3.5">
                    <p className="text-[11px] font-medium text-[#3F6B55]">Continue reading</p>
                    <p className="mt-1 font-serif text-sm font-semibold text-[#0F3D2A]">
                      Atomic Habits
                    </p>
                    <p className="text-[11px] text-[#3F6B55]">Page 27 of 306</p>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#D3E8DA]">
                      <div className="h-full w-[22%] rounded-full bg-[#14804A]" />
                    </div>
                  </div>

                  {/* Green Today's revision card */}
                  <div
                    className="flex items-center justify-between rounded-[14px] p-3.5 text-[#FFFFFF]"
                    style={{ background: "linear-gradient(135deg, #0B4A2E, #14804A)" }}
                  >
                    <div>
                      <p className="text-[11px] text-[#CFEBDA]">Today&apos;s revision</p>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <span className="font-serif text-2xl font-bold">7</span>
                        <span className="text-[11px] text-[#CFEBDA]">highlights to review</span>
                      </div>
                    </div>
                    <span className="rounded-[10px] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0F3D2A]">
                      Start
                    </span>
                  </div>
                </div>

                {/* Pages this week + Daily goal */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[14px] border border-[#D3E8DA] bg-[#FFFFFF] p-3.5">
                    <p className="text-[11px] font-medium text-[#3F6B55]">Pages this week</p>
                    <div className="mt-3 flex items-end justify-between gap-1.5 h-16">
                      {weekBars.map((b, i) => (
                        <div key={i} className="flex flex-1 flex-col items-center gap-1">
                          <div
                            className={`w-full rounded-t-[4px] ${
                              b.active ? "bg-[#0F6B40]" : "bg-[#B4EFD0]"
                            }`}
                            style={{ height: `${b.h}%` }}
                          />
                          <span className="text-[10px] text-[#3F6B55]">{b.day}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-[14px] border border-[#D3E8DA] bg-[#FFFFFF] p-3.5">
                    <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
                      <circle cx="26" cy="26" r="20" stroke="#D3E8DA" strokeWidth="5" fill="none" />
                      <circle
                        cx="26"
                        cy="26"
                        r="20"
                        stroke="#14804A"
                        strokeWidth="5"
                        fill="none"
                        strokeDasharray="125.6"
                        strokeDashoffset="37.7"
                        strokeLinecap="round"
                        transform="rotate(-90 26 26)"
                      />
                      <text
                        x="26"
                        y="30"
                        textAnchor="middle"
                        className="fill-[#0F3D2A] text-[11px] font-semibold"
                      >
                        70%
                      </text>
                    </svg>
                    <div>
                      <p className="text-[11px] font-medium text-[#3F6B55]">Daily goal</p>
                      <p className="mt-0.5 text-xs font-semibold text-[#0F3D2A]">14 of 20 pages</p>
                    </div>
                  </div>
                </div>

                {/* Recent highlights */}
                <div className="rounded-[14px] border border-[#D3E8DA] bg-[#FFFFFF] p-3.5">
                  <p className="text-[11px] font-medium text-[#3F6B55]">Recent highlights</p>
                  <div className="mt-2 space-y-1.5 text-[11px] text-[#0F3D2A]">
                    <div className="rounded-[8px] bg-[#F3FAF5] px-2.5 py-1.5 border-l-2 border-[#43C284]">
                      Habits are the compound interest of self-improvement.
                    </div>
                    <div className="rounded-[8px] bg-[#F3FAF5] px-2.5 py-1.5 border-l-2 border-[#14804A]">
                      You do not rise to the level of your goals.
                    </div>
                    <div className="rounded-[8px] bg-[#F3FAF5] px-2.5 py-1.5 border-l-2 border-[#0F6B40]">
                      Make it obvious, attractive, easy, and satisfying.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
