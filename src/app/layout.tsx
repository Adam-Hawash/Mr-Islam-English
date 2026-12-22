import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DevToolsGuard } from "@/components/DevToolsGuard";
import { SwSelfHeal } from "@/components/SwSelfHeal";
import { GATE_PATCH } from "@/lib/gate";

export const metadata: Metadata = {
  title: "Mr. Islam Mohamed | English Made Easy",
  description:
    "The official platform of Mr. Islam Mohamed — learn English with clear grammar, rich vocabulary, and focused practice in reading, writing, listening, and speaking. English Made Easy.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#12101F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" translate="no" data-scroll-behavior="smooth">
      <head>
      <meta name="google" content="notranslate" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router: fonts declared in the root layout apply to every page */}
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        {/* (2026-Z32) PWA — manifest + أيقونات iOS + تسجيل Service Worker من أول تحميل
            (من غير كده كروم مش بيعتبر المنصة قابلة للتثبيت وزرار «التطبيق» بيطلع
            تعليمات يدوية بدل نافذة التثبيت الرسمية) */}
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="antialiased">
        {/* بوابة العملاء — بتشتغل قبل أي كود تاني: كل نداءات API من المنصة
            بتبعت X-App-Gate، ونداءات الكونسول اليدوية بترجّع Forbidden */}
        <script dangerouslySetInnerHTML={{ __html: GATE_PATCH }} />
        {children}
        {/* حارس أدوات المطوّر v2 — تحذير + عدّاد 8 ثواني ثم شاشة سودة دائمة
            على الجهاز (localStorage + كوكي + IndexedDB + DeviceBan سيرفر) */}
        <DevToolsGuard />
        {
    /* (و153) الشفاء الذاتي للـ Service Worker */
  }
        <SwSelfHeal />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}}catch(e){}",
          }}
        />
      </body>
    </html>
  );
}
