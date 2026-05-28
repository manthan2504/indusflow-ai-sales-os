"use client";

export function AuthPageLoading({ mode = "signin" }) {
  const isRegister = mode === "register";

  return (
    <main className="landing-shell relative min-h-screen overflow-hidden px-4 py-6 md:px-6">
      <div className="dot-grid pointer-events-none fixed inset-0 opacity-20" />
      <div className="mesh-bg pointer-events-none fixed inset-0 opacity-90" />
      <div className="pointer-events-none absolute left-[8%] top-[12%] h-[300px] w-[300px] rounded-full bg-[rgba(0,201,167,0.08)] blur-[90px]" />
      <div className="pointer-events-none absolute right-[10%] top-[20%] h-[380px] w-[380px] rounded-full bg-[rgba(61,142,245,0.1)] blur-[110px]" />
      <div className="pointer-events-none absolute bottom-[-80px] left-1/2 h-[420px] w-[920px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(61,142,245,0.08),transparent_68%)] blur-[80px]" />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-3rem)] max-w-7xl flex-col">
        <header className="flex justify-center">
          <div className="glass glass-elevated flex w-full max-w-max items-center gap-3 rounded-full px-3 py-2 md:px-4">
            <div className="flex items-center gap-3 rounded-full px-2 py-1.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--glass-border)] bg-[color:color-mix(in_srgb,var(--glass-bg-elevated)_88%,white_12%)] text-xs font-semibold text-[var(--text-strong)]">
                E
              </span>
              <span className="text-sm font-medium tracking-[0.02em] text-[var(--text-strong)]">IndusFlow AI</span>
            </div>
            <div className="hidden items-center gap-2 md:flex">
              <div className="skeleton-shimmer h-9 w-28 rounded-full opacity-70" />
              <div className="skeleton-shimmer h-11 w-[90px] rounded-full opacity-70" />
            </div>
          </div>
        </header>

        <div className="flex flex-1 items-center py-10 md:py-14">
          <div className="grid w-full items-center gap-12 lg:grid-cols-[0.88fr_1.12fr]">
            <div className="relative z-10 text-center lg:text-left">
              <div className="skeleton-shimmer h-3 w-32 rounded-full opacity-80 lg:w-40" />
              <div className="mt-6 space-y-3">
                <div className="skeleton-shimmer h-14 w-[92%] rounded-[18px] lg:w-[80%]" />
                <div className="skeleton-shimmer h-14 w-[86%] rounded-[18px] lg:w-[74%]" />
                <div className="skeleton-shimmer h-14 w-[72%] rounded-[18px] lg:w-[64%]" />
              </div>
              <div className="mt-6 space-y-3">
                <div className="skeleton-shimmer h-5 w-[94%] rounded-full opacity-75 lg:w-[78%]" />
                <div className="skeleton-shimmer h-5 w-[88%] rounded-full opacity-75 lg:w-[70%]" />
                <div className="skeleton-shimmer h-5 w-[76%] rounded-full opacity-65 lg:w-[62%]" />
              </div>
              <div className="mt-7 skeleton-shimmer h-3 w-[88%] rounded-full opacity-70 lg:w-[66%]" />

              <div className="mt-12 grid max-w-md grid-cols-3 gap-5 mx-auto lg:mx-0 lg:max-w-none">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="rounded-[18px] px-3 py-3">
                    <div className="skeleton-shimmer h-9 w-16 rounded-[14px]" />
                    <div className="mt-2 skeleton-shimmer h-3 w-20 rounded-full opacity-75" />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="glass glass-elevated mx-auto max-w-[560px] rounded-[28px] border-white/12 bg-[rgba(10,14,24,0.76)] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.32)] md:p-8">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="skeleton-shimmer h-3 w-36 rounded-full opacity-80" />
                    <div className="mt-4 skeleton-shimmer h-10 w-44 rounded-[16px]" />
                  </div>
                  <div className="skeleton-shimmer h-7 w-28 rounded-full opacity-70" />
                </div>

                <div className="mt-4 space-y-3">
                  <div className="skeleton-shimmer h-4 w-[82%] rounded-full opacity-75" />
                  <div className="skeleton-shimmer h-4 w-[68%] rounded-full opacity-70" />
                </div>

                <div className="mt-8 space-y-5">
                  {Array.from({ length: isRegister ? 4 : 2 }).map((_, idx) => (
                    <div key={idx}>
                      <div className="skeleton-shimmer h-3 w-24 rounded-full opacity-75" />
                      <div className="mt-2 skeleton-shimmer h-[54px] w-full rounded-[16px]" />
                    </div>
                  ))}

                  <div className="skeleton-shimmer h-[56px] w-full rounded-full" />
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="skeleton-shimmer h-4 w-48 rounded-full opacity-70" />
                  <div className="skeleton-shimmer h-4 w-24 rounded-full opacity-70" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
