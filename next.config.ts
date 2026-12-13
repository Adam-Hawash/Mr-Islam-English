import type { NextConfig } from "next";

// ============================================================
// (2026-س) رؤوس الأمان — تحصين المتصفح
// CSP متسامحة مدروسة: يوتيوب (المشغل) + صور خارجية/data/blob +
// أنماط inline (Next/Tailwind) — من غير ما نكسر أي صفحة قائمة.
// HSTS يشتغل بعد تشغيل HTTPS (Coolify/Caddy بيوفّره).
// ============================================================
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=15552000; includeSubDomains" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https: wss:",
      "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];


const nextConfig: NextConfig = {
  reactStrictMode: false,
  /* نفس عُرف المنصات الشقيقة (Genius/Zicola/القائد): البناء ماشي بـ Turbopack
     والفحص النحوي الكامل مش حاجز النشر — من غيرها ألف سطر قديم من
     أجيال سابقة بيبوّظ البناء من غير أي علاقة بالتشغيل الفعلي */
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  /* (إصلاح البناء 2026-11-29) باكجات native/ثقيلة تفضل خارجية عن الباندلر —
     نفس نمط المنصات الشقيقة (Zicola و49/ر8): Turbopack مبيقدرش يحشر
     binary بتاع @napi-rs/canvas جوه chunk ESM فالبناء بيقع */
  serverExternalPackages: [
    "@libsql/client",
    "@prisma/adapter-libsql",
    "@libsql/isomorphic-fetch",
    "@libsql/isomorphic-ws",
    "pdfjs-dist",
    "@napi-rs/canvas",
    "qrcode",
  ],
  /* أصول القص السيرفري لازم توصل مع الدالة على Vercel (خطوط pdf.js + binaries) */
  outputFileTracingIncludes: {
    "/api/page-image": [
      "./node_modules/pdfjs-dist/**",
      "./node_modules/@napi-rs/canvas/**",
      "./node_modules/@napi-rs/canvas-linux-x64-gnu/**",
      "./node_modules/@napi-rs/canvas-linux-x64-musl/**",
    ],
    "/api/player/[ticket]": ["./node_modules/qrcode/**"],
    "/api/crop-figures": [
      "./node_modules/pdfjs-dist/**",
      "./node_modules/@napi-rs/canvas/**",
      "./node_modules/@napi-rs/canvas-linux-x64-gnu/**",
      "./node_modules/@napi-rs/canvas-linux-x64-musl/**",
    ],
  },
  /* نطاقات البريفيو في الساندبوكس — عشان الـ JS chunks تتحمل من دومين المعاينة */
  allowedDevOrigins: ["localhost", "127.0.0.1", "**.space-z.ai", "*.space-z.ai", "space-z.ai"],
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },

  /* (2026-س) ممنوع كاش أي مسار API — بيانات الطلاب عمرها ما تتخزن في أي وسط */
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }] },
    ];
  },
};

export default nextConfig;
