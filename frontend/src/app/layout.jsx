import { AuthProvider } from "@/contexts/auth-context";
import "./globals.css";

export const metadata = {
  title: "ENCON AI Sales Copilot",
  description: "Industrial B2B AI sales CRM"
};

export default function RootLayout({
  children
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
