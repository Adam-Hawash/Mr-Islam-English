import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

/**
 * تحديد مسار قاعدة البيانات بذكاء حسب البيئة:
 *
 * 1) محلي/ساندبوكس: فيه DATABASE_URL في .env بيأشر على الملف الحقيقي → نستخدمه زي ما هو.
 * 2) Vercel (Serverless): مفيش DATABASE_URL، والملف المرفوع مع الريبو للقراءة فقط
 *    → ننسخ القاعدة المرفقة (db/custom.db) إلى /tmp ونشتغل عليها،
 *    عشان عمليات الكتابة (إضافة إعلان/درس) تشتغل من غير أخطاء.
 */
function resolveDatabaseUrl(): string {
  const envUrl = process.env.DATABASE_URL;
  if (envUrl) {
    const filePath = envUrl.replace(/^file:/, "");
    try {
      if (filePath && fs.existsSync(filePath)) return envUrl;
    } catch {
      /* تجاهل — نكمل للبديل */
    }
  }

  const bundled = path.join(process.cwd(), "db", "custom.db");
  if (fs.existsSync(bundled)) {
    try {
      const writable = path.join("/tmp", "mr-sabry-db.sqlite");
      if (!fs.existsSync(writable)) fs.copyFileSync(bundled, writable);
      return `file:${writable}`;
    } catch {
      return `file:${bundled}`;
    }
  }

  return envUrl ?? "file:./db/custom.db";
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: resolveDatabaseUrl(),
    log: [],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

// ============================================================
// (2026-س) استعادة أدوات الكتابة الآمنة — كانت مفقودة من نسخة db.ts
// وكل راوتات الكتابة بتستوردها:
//   safeWrite(fn)  → تسلسل الكتابات (SQLite lock واحد في نفس اللحظة)
//                    + إعادة محاولة تلقائية على الأخطاء اللحظية.
//   withRetry(fn)  → إعادة محاولة عامة على أخطاء الشبكة/الانشغال.
// ============================================================
let writeChain: Promise<any> = Promise.resolve();

const RETRYABLE =
  /SQLITE_BUSY|SQLITE_LOCKED|database is locked|database table is locked|CONNRESET|ECONNRESET|ETIMEDOUT|socket hang up|Connection terminated|BUSY/i;

export async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 4,
  baseDelay = 150
): Promise<T> {
  let lastErr: any = null;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e: any) {
      lastErr = e;
      let msg = String((e && (e.message || e.code)) || e || "");
      if (!RETRYABLE.test(msg) || i === attempts - 1) throw e;
      await new Promise(function (r) {
        setTimeout(r, baseDelay * (i + 1) + Math.random() * 100);
      });
    }
  }
  throw lastErr;
}

export function safeWrite<T>(fn: () => Promise<T>): Promise<T> {
  let run = writeChain.then(function () {
    return withRetry(fn);
  });
  writeChain = run.then(
    function () {},
    function () {}
  );
  return run;
}

