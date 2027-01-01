import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "InternLK — Sri Lanka IT Internship Hub",
  description:
    "Discover Sri Lanka's latest IT, Software Engineering, QA, Data/AI, DevOps, UI/UX, and Cybersecurity internships aggregated from company career pages, Rooster, TopJobs, and LinkedIn in one place.",
  keywords: [
    "Sri Lanka IT Internships",
    "Software Engineering Intern Sri Lanka",
    "Colombo Tech Internships",
    "QA Intern Sri Lanka",
    "Data Science Intern Sri Lanka",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1224",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
