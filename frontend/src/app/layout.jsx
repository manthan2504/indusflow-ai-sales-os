import { AuthProvider } from "@/contexts/auth-context";
import { GlobalErrorBoundary } from "@/components/errors/global-error-boundary";
import { Bricolage_Grotesque, Cormorant_Garamond, Plus_Jakarta_Sans, Space_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-heading" });
const cormorantGaramond = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-accent", weight: ["500", "600", "700"], style: ["italic"] });
const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body" });
const spaceMono = Space_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "700"] });

export const metadata = {
  title: "IndusFlow AI Sales OS",
  description: "AI-powered industrial sales and sourcing operating system."
};

export default function RootLayout({
  children
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var saved = localStorage.getItem("theme");
                  var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
                  var isDark = saved ? saved === "dark" : prefersDark;
                  document.documentElement.classList.toggle("dark", isDark);
                  document.documentElement.classList.toggle("light", !isDark);
                } catch (_) {}
              })();
            `
          }}
        />
      </head>
      <body className={`${bricolageGrotesque.variable} ${cormorantGaramond.variable} ${plusJakartaSans.variable} ${spaceMono.variable} font-[family-name:var(--font-body)]`}>
        <GlobalErrorBoundary>
          <AuthProvider>
            {children}
            <Toaster position="top-right" duration={3000} richColors />
          </AuthProvider>
        </GlobalErrorBoundary>
      </body>
    </html>
  );
}
