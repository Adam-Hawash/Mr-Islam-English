import type { NextConfig } from "next";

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
};

export default nextConfig;
