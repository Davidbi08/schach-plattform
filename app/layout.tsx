import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import OfflineRegistration from "./offline-registration";
import AppNavigation from "./navigation";
import RatingPlacementGate from "./rating-placement-gate";
import { DirectMessageNotifications } from "@/components/direct-message-notifications";
import { AdminCenterProvider } from "@/components/admin-center-provider";
import { PrivacyNoticeGate } from "@/components/privacy-notice-gate";
import { AccountProgressSync } from "@/components/account-progress-sync";
import { LastSeenHeartbeat } from "@/components/last-seen-heartbeat";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CHESSCAGE – Schachtraining und Partienanalyse",
  description: "Analysiere deine Partien, trainiere gezielt und organisiere Schachtraining für deinen Verein.",
  icons: {
    icon: "/favicon.ico?v=10",
    apple: [{ url: "/chess-logo-180.png?v=10", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className={geistSans.variable + " " + geistMono.variable + " h-full antialiased"}>
      <body className="min-h-full flex flex-col">
        <OfflineRegistration />
        <DirectMessageNotifications>
          <AdminCenterProvider>
            <AppNavigation />
            <RatingPlacementGate />
            <PrivacyNoticeGate />
            <AccountProgressSync />
            <LastSeenHeartbeat />
            <div className="app-content min-h-screen pt-14 md:pt-0 md:pl-72">{children}</div>
          </AdminCenterProvider>
        </DirectMessageNotifications>
      </body>
    </html>
  );
}
