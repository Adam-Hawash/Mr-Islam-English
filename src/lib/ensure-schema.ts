// @ts-nocheck
// Shared database self-repair: full schema DDL (tables + columns + fixes).
// Used by /api/setup-db (manual) and /api/health (auto-heal when tables are
// missing) so a freshly-swapped database repairs itself instead of 500ing
// every API (the "الفديو مش شغال" outage class).
import { createClient } from '@libsql/client'

export function makeLibsqlClient() {
  var dbUrl = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || ''
  var authToken = process.env.TURSO_AUTH_TOKEN || process.env.DATABASE_AUTH_TOKEN || ''
  if (!dbUrl) return null
  return createClient({ url: dbUrl, authToken: authToken || undefined })
}

export var SCHEMA_TABLES = [
  'CREATE TABLE IF NOT EXISTS StudentGroup (id TEXT PRIMARY KEY, name TEXT NOT NULL, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS VideoGroupSchedule (id TEXT PRIMARY KEY, videoId TEXT NOT NULL, groupId TEXT NOT NULL, unlockAt DATETIME, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Admin (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, name TEXT NOT NULL DEFAULT "Admin", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Student (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, password TEXT NOT NULL DEFAULT "", grade TEXT NOT NULL, status TEXT NOT NULL DEFAULT "pending", parentName TEXT NOT NULL DEFAULT "", parentPhone TEXT NOT NULL DEFAULT "", loginCount INTEGER NOT NULL DEFAULT 0, lastLogin DATETIME, isPaidAccess INTEGER NOT NULL DEFAULT 0, deviceId TEXT NOT NULL DEFAULT "", deviceFp TEXT NOT NULL DEFAULT "", deviceTraits TEXT NOT NULL DEFAULT "", creationDeviceId TEXT NOT NULL DEFAULT "", creationDeviceFp TEXT NOT NULL DEFAULT "", deviceType TEXT NOT NULL DEFAULT "", allowAllDevices INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS StudentActivity (id TEXT PRIMARY KEY, studentId TEXT NOT NULL, action TEXT NOT NULL, details TEXT DEFAULT "", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (studentId) REFERENCES Student(id) ON DELETE CASCADE)',
  'CREATE TABLE IF NOT EXISTS Video (id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT DEFAULT "", filePath TEXT DEFAULT "", fileType TEXT DEFAULT "", thumbnail TEXT DEFAULT "", grade TEXT NOT NULL, price REAL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Homework (id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT "", filePath TEXT DEFAULT "", fileType TEXT DEFAULT "", thumbnail TEXT DEFAULT "", answerKeyPath TEXT DEFAULT "", answerKeyType TEXT DEFAULT "", grade TEXT NOT NULL, questions TEXT DEFAULT "", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Exam (id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT "", filePath TEXT DEFAULT "", fileType TEXT DEFAULT "", thumbnail TEXT DEFAULT "", answerKeyPath TEXT DEFAULT "", answerKeyType TEXT DEFAULT "", grade TEXT NOT NULL, questions TEXT DEFAULT "", passScore REAL DEFAULT 50, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS ExamResult (id TEXT PRIMARY KEY, examId TEXT NOT NULL, studentId TEXT NOT NULL, score REAL DEFAULT 0, maxScore REAL DEFAULT 100, submittedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, answers TEXT DEFAULT \'\', writingGrades TEXT DEFAULT \'\', FOREIGN KEY (studentId) REFERENCES Student(id) ON DELETE CASCADE, FOREIGN KEY (examId) REFERENCES Exam(id) ON DELETE CASCADE)',
  'CREATE TABLE IF NOT EXISTS Announcement (id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT "", grade TEXT NOT NULL, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Discussion (id TEXT PRIMARY KEY, studentId TEXT NOT NULL, studentName TEXT NOT NULL, grade TEXT NOT NULL, content TEXT NOT NULL, isAdminReply INTEGER NOT NULL DEFAULT 0, likes INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS SiteConfig (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, value TEXT DEFAULT "", updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Media (id TEXT PRIMARY KEY, filename TEXT NOT NULL, filePath TEXT NOT NULL, fileType TEXT NOT NULL, fileSize TEXT DEFAULT "", data TEXT DEFAULT "", category TEXT DEFAULT "general", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS VideoProgress (id TEXT PRIMARY KEY, studentId TEXT NOT NULL, videoId TEXT NOT NULL, watchedSeconds REAL DEFAULT 0, totalSeconds REAL DEFAULT 0, completed INTEGER NOT NULL DEFAULT 0, lastWatchedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(studentId, videoId))',
  'CREATE TABLE IF NOT EXISTS GalleryImage (id TEXT PRIMARY KEY, title TEXT DEFAULT "", filePath TEXT DEFAULT "", type TEXT DEFAULT "image", videoUrl TEXT DEFAULT "", thumbnail TEXT DEFAULT "", sortOrder INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS Payment (id TEXT PRIMARY KEY, studentId TEXT NOT NULL, studentName TEXT DEFAULT "", studentPhone TEXT DEFAULT "", studentGrade TEXT DEFAULT "", method TEXT DEFAULT "", amount REAL DEFAULT 0, videoId TEXT DEFAULT "", videoTitle TEXT DEFAULT "", receiptPath TEXT DEFAULT "", receiptType TEXT DEFAULT "", status TEXT NOT NULL DEFAULT "pending", note TEXT DEFAULT "", reviewedAt DATETIME, reviewedBy TEXT DEFAULT "", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (studentId) REFERENCES Student(id) ON DELETE CASCADE)',
  'CREATE TABLE IF NOT EXISTS VideoAccess (id TEXT PRIMARY KEY, videoId TEXT NOT NULL, studentId TEXT NOT NULL, grantedBy TEXT NOT NULL DEFAULT "admin", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(videoId, studentId))',
  'CREATE TABLE IF NOT EXISTS PlayTicket (id TEXT PRIMARY KEY, videoId TEXT NOT NULL, studentId TEXT DEFAULT "", createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, expiresAt DATETIME NOT NULL, consumed INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS Complaint (id TEXT PRIMARY KEY, studentId TEXT DEFAULT "", studentName TEXT DEFAULT "", phone TEXT DEFAULT "", grade TEXT DEFAULT "", message TEXT NOT NULL, summary TEXT DEFAULT "", source TEXT NOT NULL DEFAULT "student", status TEXT NOT NULL DEFAULT "new", reply TEXT DEFAULT "", reviewedAt DATETIME, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  // (2026-و37) حساب ولي الأمر — مربوط بحساب ابنه بـ studentId (زي ما هو في Student.parentPhone)
  'CREATE TABLE IF NOT EXISTS Parent (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT "", phone TEXT NOT NULL UNIQUE, password TEXT NOT NULL DEFAULT "", studentId TEXT NOT NULL, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  /* (2026-و79) ولي الأمر بعدة أبناء — كل الأبناء المدموجين في حساب واحد */
  'CREATE TABLE IF NOT EXISTS ParentStudent (id TEXT PRIMARY KEY, parentId TEXT NOT NULL, studentId TEXT NOT NULL, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(parentId, studentId))',
  // (2026-و40) الكتب والملازم — مكتبة PDF للطالب (تاب أدمن + تاب طالب)
  // (و43) sourceUrl: لينك خارجي للكتب الكبيرة — من غير تخزين الملف في قاعدة البيانات
  'CREATE TABLE IF NOT EXISTS Book (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT \'\', filePath TEXT NOT NULL DEFAULT \'\', fileName TEXT NOT NULL DEFAULT \'\', sourceUrl TEXT NOT NULL DEFAULT \'\', fileType TEXT NOT NULL DEFAULT \'application/pdf\', sizeBytes INTEGER NOT NULL DEFAULT 0, grade TEXT NOT NULL DEFAULT \'\', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL)',
  // (2026-و44) الإشعارات — رد الشكوى/الكتب الجديدة/امتحانات وواجبات جديدة
  'CREATE TABLE IF NOT EXISTS Notification (id TEXT PRIMARY KEY, studentId TEXT NOT NULL, type TEXT NOT NULL DEFAULT \'general\', title TEXT NOT NULL, body TEXT NOT NULL DEFAULT \'\', read INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  /* (2026-و66) ساحة التحدي — غرف الجروبات + اللاعبين + تحدي المستر + الفلاش كاردز
     (2026-و88) timed (بوقت/من غير وقت) + qSeconds (ثواني السؤال الواحد للأسئلة العامة) */
  'CREATE TABLE IF NOT EXISTS BattleRoom (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, title TEXT DEFAULT \'\', hostPlayerId TEXT DEFAULT \'\', status TEXT NOT NULL DEFAULT \'lobby\', questions TEXT NOT NULL DEFAULT \'[]\', currentIndex INTEGER NOT NULL DEFAULT 0, questionStartAt TEXT NOT NULL DEFAULT \'0\', startedAt TEXT DEFAULT \'\', mode TEXT DEFAULT \'general\', difficulty TEXT DEFAULT \'mixed\', cardSeconds INTEGER DEFAULT 15, timed INTEGER DEFAULT 1, qSeconds INTEGER DEFAULT 25, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS BattlePlayer (id TEXT PRIMARY KEY, roomId TEXT NOT NULL, name TEXT NOT NULL, token TEXT DEFAULT \'\', isHost INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 0, answers TEXT NOT NULL DEFAULT \'{}\', lastSeen TEXT NOT NULL DEFAULT \'0\', studentId TEXT DEFAULT \'\', qIndex INTEGER DEFAULT 0, qStartAt TEXT DEFAULT \'\', finishedAt TEXT DEFAULT \'\', finished INTEGER DEFAULT 0, status TEXT DEFAULT \'active\', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS TeacherChallenge (id TEXT PRIMARY KEY, title TEXT NOT NULL, question TEXT NOT NULL, options TEXT NOT NULL DEFAULT \'[]\', correctIndex INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 30, durationMin INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, closesAt DATETIME, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS ChallengeEntry (id TEXT PRIMARY KEY, challengeId TEXT NOT NULL, studentId TEXT DEFAULT \'\', name TEXT NOT NULL, isTeacher INTEGER NOT NULL DEFAULT 0, choice INTEGER NOT NULL DEFAULT -1, correct INTEGER NOT NULL DEFAULT 0, timeMs INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS FlashcardScore (id TEXT PRIMARY KEY, studentId TEXT DEFAULT \'\', name TEXT NOT NULL, score INTEGER NOT NULL DEFAULT 0, correctCount INTEGER NOT NULL DEFAULT 0, totalCards INTEGER NOT NULL DEFAULT 10, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  /* (2026-و66) الخرائط الذهنية التفاعلية */
  'CREATE TABLE IF NOT EXISTS MindMap (id TEXT PRIMARY KEY, videoId TEXT DEFAULT \'\', title TEXT NOT NULL, sourceType TEXT DEFAULT \'youtube\', sourceUrl TEXT DEFAULT \'\', sourceName TEXT DEFAULT \'\', data TEXT NOT NULL DEFAULT \'{}\', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  /* (2026-و68) بنك أسئلة التحدي — المستر يرفع ملفات → استخراج إنجليزي →
     الطالب ياخد أسئلة عشوائية من كل الملفات + محاولات محفوظة بلوحة ترتيب */
  'CREATE TABLE IF NOT EXISTS ChallengeBankQuestion (id TEXT PRIMARY KEY, fileName TEXT DEFAULT \'\', question TEXT NOT NULL, options TEXT NOT NULL DEFAULT \'[]\', correctIndex INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 10, active INTEGER NOT NULL DEFAULT 1, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS ChallengeAttempt (id TEXT PRIMARY KEY, studentId TEXT DEFAULT \'\', name TEXT NOT NULL, score INTEGER NOT NULL DEFAULT 0, correctCount INTEGER NOT NULL DEFAULT 0, totalQuestions INTEGER NOT NULL DEFAULT 10, timeMs INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  /* (و70-ج) كروت الفلاش بتاعة المستر — «تحدي على الـ flash cards والحاجات
     اللي احنا بنحطها» — الأمام سؤال والظهر إجابة (بالإنجليزي) والطالب
     بيتحدي عليها بنفس مؤقت الفلاش كاردز ولوحة الشرف */
  'CREATE TABLE IF NOT EXISTS FlashcardCard (id TEXT PRIMARY KEY, fileName TEXT DEFAULT \'\', front TEXT NOT NULL, back TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  /* (2026-و89) اشتراكات Web Push لولي الأمر — الإشعار الخارجي بقى إشعار براوزر حقيقي
     (مش واتساب — طلب المستر) — كل صف = جهاز مشترك لرقم ولي أمر مطبّع */
  'CREATE TABLE IF NOT EXISTS ParentPushSubscription (id TEXT PRIMARY KEY, parentId TEXT NOT NULL DEFAULT \'\', endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL DEFAULT \'\', auth TEXT NOT NULL DEFAULT \'\', userAgent TEXT NOT NULL DEFAULT \'\', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE INDEX IF NOT EXISTS idx_pps_parent ON ParentPushSubscription(parentId)',
  /* (2026-س) التحصين الأمني — سجل التدقيق: فشل الدخول + أفعال الأدمن + الحوادث */
  /* (2026-س) جدول الدروس — كان ناقص من قاعدة الإنتاج */
  'CREATE TABLE IF NOT EXISTS Lesson (id TEXT PRIMARY KEY, title TEXT NOT NULL, grade TEXT NOT NULL, description TEXT DEFAULT \'\', url TEXT, "order" INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  "CREATE TABLE IF NOT EXISTS AuditLog (id TEXT PRIMARY KEY, actor TEXT DEFAULT '', actorId TEXT DEFAULT '', action TEXT DEFAULT '', target TEXT DEFAULT '', ip TEXT DEFAULT '', details TEXT DEFAULT '', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  'CREATE INDEX IF NOT EXISTS idx_audit_created ON AuditLog(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_audit_action ON AuditLog(action, createdAt)',
  /* (2026-س) جداول المتجر — كانت ناقصة من قاعدة البيانات فكانت /api/catalog
     و /api/products و /api/pharmacy بيرجعوا 500 */
  "CREATE TABLE IF NOT EXISTS Brand (id TEXT PRIMARY KEY, name TEXT NOT NULL, nameAr TEXT DEFAULT '', slug TEXT NOT NULL UNIQUE, color TEXT DEFAULT '#0E7490', featured INTEGER NOT NULL DEFAULT 0, sortOrder INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS Category (id TEXT PRIMARY KEY, name TEXT NOT NULL, nameAr TEXT DEFAULT '', nameEn TEXT DEFAULT '', slug TEXT NOT NULL UNIQUE, \"group\" TEXT DEFAULT 'health', icon TEXT DEFAULT '💊', emoji TEXT DEFAULT '💊', sortOrder INTEGER NOT NULL DEFAULT 0, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS Product (id TEXT PRIMARY KEY, name TEXT NOT NULL, nameAr TEXT DEFAULT '', nameEn TEXT DEFAULT '', slug TEXT NOT NULL UNIQUE, brandId TEXT, categoryId TEXT, description TEXT DEFAULT '', price REAL DEFAULT 0, oldPrice REAL, emoji TEXT DEFAULT '💊', image TEXT DEFAULT '', skinType TEXT, size TEXT, stock INTEGER NOT NULL DEFAULT 0, tags TEXT DEFAULT '[]', featured INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS Order (id TEXT PRIMARY KEY, orderNumber TEXT DEFAULT '', name TEXT DEFAULT '', customerName TEXT DEFAULT '', phone TEXT NOT NULL, city TEXT DEFAULT '', governorate TEXT DEFAULT '', area TEXT, address TEXT, notes TEXT, shippingMethod TEXT DEFAULT '', paymentMethod TEXT DEFAULT '', promoCode TEXT DEFAULT '', subtotal REAL DEFAULT 0, offerDiscount REAL DEFAULT 0, promoDiscount REAL DEFAULT 0, shippingFee REAL DEFAULT 0, discount REAL DEFAULT 0, total REAL DEFAULT 0, status TEXT DEFAULT 'new', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS OrderItem (id TEXT PRIMARY KEY, orderId TEXT NOT NULL, productId TEXT, name TEXT DEFAULT '', emoji TEXT DEFAULT '', price REAL DEFAULT 0, qty INTEGER DEFAULT 1)",
  "CREATE TABLE IF NOT EXISTS PromoCode (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, type TEXT DEFAULT 'percent', value REAL DEFAULT 0, minTotal REAL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS SiteSetting (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, value TEXT DEFAULT '', updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  "CREATE TABLE IF NOT EXISTS AdminUser (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, name TEXT DEFAULT '', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
]

var SCHEMA_COLUMNS = [
  /* (2026-س) أعمدة المتجر — للقواعد اللي اتعملت قبل التوسعة */
  ['Product', 'nameAr', 'TEXT', "DEFAULT ''"],
  ['Product', 'nameEn', 'TEXT', "DEFAULT ''"],
  ['Brand', 'nameAr', 'TEXT', "DEFAULT ''"],
  ['Category', 'nameAr', 'TEXT', "DEFAULT ''"],
  ['Category', 'nameEn', 'TEXT', "DEFAULT ''"],
  ['Category', 'icon', 'TEXT', "DEFAULT '💊'"],
  ['Order', 'orderNumber', 'TEXT', "DEFAULT ''"],
  ['Order', 'customerName', 'TEXT', "DEFAULT ''"],
  ['Order', 'city', 'TEXT', "DEFAULT ''"],
  ['Order', 'shippingMethod', 'TEXT', "DEFAULT ''"],
  ['Order', 'paymentMethod', 'TEXT', "DEFAULT ''"],
  ['Order', 'offerDiscount', 'REAL', 'DEFAULT 0'],
  ['Order', 'promoDiscount', 'REAL', 'DEFAULT 0'],
  ['Order', 'shippingFee', 'REAL', 'DEFAULT 0'],
  /* (2026-س) التحصين الأمني — إجبار تغيير كلمة السر بعد التسريب:
     1 لكل الحسابات المتأثرة بعد ترحيل pwd_secure_v1، وبترجع 0
     أول ما صاحب الحساب يعين كلمة سر جديدة من /api/auth/change-password */
  ['Student', 'mustResetPassword', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Parent', 'mustResetPassword', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Admin', 'mustResetPassword', 'INTEGER', 'NOT NULL DEFAULT 0'],
  /* (2026-س) سجل التدقيق الأمني — فشل الدخول + أفعال الأدمن + الحوادث
     (جدول AuditLog كامل موجود في SCHEMA_TABLES فوق) */
  /* (2026-و66) نظام منع الغش الذكي — سجل المخالفات في نتايج الامتحان:
     cheatStrikes = عدد مرات مغادرة الامتحان (تبويب/تصغير/خروج)
     autoSubmitted = 1 لو الامتحان اتسلم تلقائيًا لتجاوز الحد المسموح
     penaltyPoints = النقاط المخصومة بسبب المخالفات */
  ['ExamResult', 'cheatStrikes', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['ExamResult', 'autoSubmitted', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['ExamResult', 'penaltyPoints', 'INTEGER', 'NOT NULL DEFAULT 0'],
  /* (2026-و38) ميعاد المجموعة — طلب المستر: كل مجموعة لازم ليها وقت */
  ['StudentGroup', 'meetingTime', 'TEXT', "DEFAULT ''"],
  ['Student', 'password', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'isPaidAccess', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Student', 'parentName', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'parentPhone', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'deviceId', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'deviceFp', 'TEXT', "NOT NULL DEFAULT ''"],
  // مكوّنات الجهاز الخام (JSON) — للمطابقة الذكية عند تعرّف نفس الجهاز
  ['Student', 'deviceTraits', 'TEXT', "NOT NULL DEFAULT ''"],
  // جهاز إنشاء الحساب — ثابت: بيتكتب وقت التسجيل بس والدخول بيتحقق ضده حصريًا
  ['Student', 'creationDeviceId', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'creationDeviceFp', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'deviceType', 'TEXT', "NOT NULL DEFAULT ''"],
  ['Student', 'allowAllDevices', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Video', 'price', 'REAL', 'DEFAULT 0'],
  ['Video', 'fileType', 'TEXT', "DEFAULT ''"],
  ['Video', 'thumbnail', 'TEXT', "DEFAULT ''"],
  // nativeEmbed (كود HTML embed) اتلغت 2026-و4 بطلب المستر — العمود مش بيتضاف في قواعد جديدة
  ['Homework', 'questions', 'TEXT', "DEFAULT ''"],
  ['Homework', 'answerKeyPath', 'TEXT', "DEFAULT ''"],
  ['Homework', 'answerKeyType', 'TEXT', "DEFAULT ''"],
  ['Homework', 'thumbnail', 'TEXT', "DEFAULT ''"],
  ['Homework', 'fileType', 'TEXT', "DEFAULT ''"],
  ['Homework', 'content', 'TEXT', "DEFAULT ''"],
  ['Exam', 'questions', 'TEXT', "DEFAULT ''"],
  ['Exam', 'answerKeyPath', 'TEXT', "DEFAULT ''"],
  ['Exam', 'answerKeyType', 'TEXT', "DEFAULT ''"],
  ['Exam', 'thumbnail', 'TEXT', "DEFAULT ''"],
  ['Exam', 'fileType', 'TEXT', "DEFAULT ''"],
  ['Exam', 'content', 'TEXT', "DEFAULT ''"],
  // نماذج الامتحان العشوائية (JSON array) — كل طالب بيشوف نموذج واحد عشوائي
  ['Exam', 'models', 'TEXT', "DEFAULT ''"],
  // طريقة التوزيع (2026-و): random = عشوائي ثابت لكل طالب | fixed = نموذج واحد للكل
  ['Exam', 'modelMode', 'TEXT', "DEFAULT 'random'"],
  ['Exam', 'fixedModel', 'TEXT', "DEFAULT ''"],
  ['Exam', 'passScore', 'REAL', 'DEFAULT 50'],
  ['ExamResult', 'score', 'REAL', 'DEFAULT 0'],
  ['ExamResult', 'maxScore', 'REAL', 'DEFAULT 100'],
  ['ExamResult', 'answers', 'TEXT', "DEFAULT ''"],
  ['ExamResult', 'writingGrades', 'TEXT', "DEFAULT ''"],
  ['Announcement', 'content', 'TEXT', "DEFAULT ''"],
  ['Discussion', 'likes', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Discussion', 'isAdminReply', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Media', 'data', 'TEXT', "DEFAULT ''"],
  ['Media', 'category', 'TEXT', "DEFAULT 'general'"],
  ['Media', 'fileSize', 'TEXT', "DEFAULT ''"],
  ['GalleryImage', 'type', 'TEXT', "DEFAULT 'image'"],
  ['GalleryImage', 'videoUrl', 'TEXT', "DEFAULT ''"],
  // (و45) صورة مصغرة لعناصر الفيديو في المعرض — أوتوماتيك من اليوتيوب + قابلة للتعديل
  ['GalleryImage', 'thumbnail', 'TEXT', "DEFAULT ''"],
  ['GalleryImage', 'sortOrder', 'INTEGER', 'NOT NULL DEFAULT 0'],
  ['Payment', 'studentPhone', 'TEXT', "DEFAULT ''"],
  ['Payment', 'studentGrade', 'TEXT', "DEFAULT ''"],
  ['Payment', 'method', 'TEXT', "DEFAULT ''"],
  ['Payment', 'receiptType', 'TEXT', "DEFAULT ''"],
  ['Payment', 'note', 'TEXT', "DEFAULT ''"],
  ['Payment', 'reviewedAt', 'DATETIME', ''],
  ['Payment', 'reviewedBy', 'TEXT', "DEFAULT ''"],
  // (2026-و29) نظام المجموعات — عمود مجموعة الطالب + استهداف المجموعات للامتحانات والواجبات
  ['Student', 'groupId', 'TEXT', "DEFAULT ''"],
  ['Exam', 'targetGroupIds', 'TEXT', "DEFAULT ''"],
  ['Homework', 'targetGroupIds', 'TEXT', "DEFAULT ''"],
  // (و43) الكتب بلينك خارجي — عمود sourceUrl لجدول Book (التخزين على الدرايف مش في القاعدة)
  ['Book', 'sourceUrl', 'TEXT', "NOT NULL DEFAULT ''"],
  // (2026-و80) تصنيف الكتاب: واجب (homework) / أسئلة (questions) / الاتنين (both)
  // — كان ناقص من و79 على Turso (العمود لازم يكون هنا + تغيير البصمة)
  ['Book', 'usage', 'TEXT', "DEFAULT 'both'"],
  // (2026-و68-إضافي) فيديو المستر في تحدي المستر — طلب المستر: «يصور فيديو ويعمله
  // في التحديات» — videoUrl: لينك يوتيوب خام أو مسار /api/files/<id> لملف مرفوع،
  // videoType: 'youtube' | 'file' | '' (فاضي = مفيش فيديو — الواجهة بتخفي البلوك)
  ['TeacherChallenge', 'videoUrl', 'TEXT', "DEFAULT ''"],
  ['TeacherChallenge', 'videoType', 'TEXT', "DEFAULT ''"],
  /* (و72) السباق الفردي في تحدي الجروبات — كل لاعب ليه مؤقت وسؤال مستقل:
     BattlePlayer.studentId (ربط الحساب + منع العودة بعد الخروج)
     qIndex/qStartAt (سؤالي الحالي وبدايته — تقدم لكل لاعب لوحده)
     finished/finishedAt (خلّص؟ وإمتى — لترتيب «مين خلّص الأول»)
     status (active | left — الخروج من أي مرحلة)
     BattleRoom.startedAt (بداية السباق — ساعة التوقيت) mode/difficulty/cardSeconds (خيارات الغرفة) */
  ['BattlePlayer', 'studentId', 'TEXT', "DEFAULT ''"],
  ['BattlePlayer', 'qIndex', 'INTEGER', 'DEFAULT 0'],
  ['BattlePlayer', 'qStartAt', 'TEXT', "DEFAULT ''"],
  ['BattlePlayer', 'finishedAt', 'TEXT', "DEFAULT ''"],
  ['BattlePlayer', 'finished', 'INTEGER', 'DEFAULT 0'],
  ['BattlePlayer', 'status', 'TEXT', "DEFAULT 'active'"],
  ['BattleRoom', 'startedAt', 'TEXT', "DEFAULT ''"],
  ['BattleRoom', 'mode', 'TEXT', "DEFAULT 'general'"],
  ['BattleRoom', 'difficulty', 'TEXT', "DEFAULT 'mixed'"],
  ['BattleRoom', 'cardSeconds', 'INTEGER', 'DEFAULT 15'],
  // (2026-و88) وضع التوقيت في تحدي الجروبات — طلب المستر: في الأسئلة العامة
  // «يقدر يحدد السؤال يبقى بوقت ولا من غير وقت ويختار الوقت بتاعه قد ايه»
  ['BattleRoom', 'timed', 'INTEGER', 'DEFAULT 1'],
  ['BattleRoom', 'qSeconds', 'INTEGER', 'DEFAULT 25'],
]

var SCHEMA_FIXES = [
  'UPDATE Student SET password = \'\' WHERE password IS NULL',
  'UPDATE Student SET isPaidAccess = 0 WHERE isPaidAccess IS NULL',
  'UPDATE Student SET deviceId = \'\' WHERE deviceId IS NULL',
  'UPDATE Student SET deviceFp = \'\' WHERE deviceFp IS NULL',
  'UPDATE Student SET creationDeviceId = \'\' WHERE creationDeviceId IS NULL',
  'UPDATE Student SET creationDeviceFp = \'\' WHERE creationDeviceFp IS NULL',
  'UPDATE Student SET deviceTraits = \'\' WHERE deviceTraits IS NULL',
  'UPDATE Student SET deviceType = \'\' WHERE deviceType IS NULL',
  // ===== تصحيح اسم المنصة (Maths Genius → Math Genius) لمرة واحدة =====
  // القيم المخزنة في قاعدة البيانات من نسخ قديمة — بنصححها مرة واحدة (idempotent)
  "UPDATE SiteConfig SET value = REPLACE(value, 'Maths Genius', 'Math Genius') WHERE key IN ('navbar_brand', 'hero_title_line1', 'footer_brand', 'footer_copyright', 'guide_subtitle') AND value LIKE '%Maths Genius%'",
  // ===== تصحيح اسم المستر (الاسم الرسمي: **مستر وائل خضير** بطلب المستر حرفيًا) =====
  // أي قيمة مخزنة فيها اسم غلط (مستر شريف / 'مستر وائل الخضيري' من ترحيل قديم)
  // بتتصحح مرة واحدة هنا (idempotent) + على القراءة في /api/config
  "UPDATE SiteConfig SET value = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(value, 'Mr. Sherif ElSayed', 'Wael Khodair'), 'مستر شريف السيد', 'مستر وائل خضير'), 'نصائح مستر شريف', 'نصائح مستر وائل خضير'), 'Mr. Wael El-Khadiry', 'Wael Khodair'), 'مستر وائل الخضيري', 'مستر وائل خضير') WHERE value LIKE '%Sherif ElSayed%' OR value LIKE '%شريف السيد%' OR (value LIKE '%مستر شريف%' AND key LIKE 'tips_%') OR value LIKE '%Mr. Wael El-Khadiry%' OR value LIKE '%الخضيري%'",
  // ===== (و80) إصلاح «التغييرات بترجع بعد الـ reload» — شيل الترحيلات الإجبارية
  // اللي كانت بتفرض أسماء ثابتة على مفاتيح بتعدلها الأدمن (navbar_subtitle /
  // hero_title_line2 / instructor_name): كان أول نشر جديد بيرجّع القيم القديمة
  // فوق تعديل الأدمن. التصحيحات القديمة اتعملت فعلاً على قاعدة البيانات من قبل،
  // فمش محتاجين نكررها — والقراءة في /api/config بقت زي ما هي من غير أي تعديل.
  // ===== (2026-و79) تصحيح اسم المطور (التهجئة المطلوبة من المستر: **Adam Hawash**) =====
  // أي قيمة مخزنة فيها 'Adham Hawash' (التهجئة القديمة) بتتصحح مرة واحدة هنا (idempotent)
  "UPDATE SiteConfig SET value = REPLACE(value, 'Adham Hawash', 'Adam Hawash') WHERE (key LIKE '%made_by%' OR key LIKE '%developer_label%') AND value LIKE '%Adham Hawash%'",
  // ===== (2026-و31) صورة المعلم = الأساسية والبديلة (طلب المستر حرفيًا: «صورة المعلم
  // تكون هي الأساسية والبديلة، ما تحطش حاجة من دماغك») =====
  // روابط الصور القديمة (i.imghos.co) كانت متخزنة في الكاش عند الطلاب بصورة مش
  // بتاعة المستر — بتتحول لملف محلي جديد خالص (mr-wael-photo.webp) يكسر الكاش،
  // فيبقى الأساسي (قاعدة البيانات) والبديل (الفولباك في الكود) نفس الصورة بالظبط.
  // مرة واحدة فقط (idempotent): لو الأدمن رفع صورة تانية بعدين مش هتتلمس.
  "UPDATE SiteConfig SET value = '/images/mr-wael-photo.webp' WHERE key IN ('instructor_photo', 'site_logo', 'favicon_url') AND (value LIKE '%i.imghos.co%' OR value LIKE '%instructor.webp%')",
  // ===== ترحيل لمرة واحدة (idempotent) =====
  // الحسابات الموجودة اللي ملهاش ربط إنشاء: نثبّت الربط الحالي كـ"جهاز إنشاء"
  // عشان مفيش حساب يتحجب فجأة بعد الترقية. الربط ده بعدها **ثابت** — أي جهاز
  // غريب بيتمنع، والمستر يقدر يعمل "فك الربط" من لوحة التحكم لأي طالب.
  // مستثنى: القيم القديمة الفاشلة (null/undefined/dev_null/none) — الحسابات دي
  // هتتربط بأول جهاز يدخل بيه زي قبل بالظبط.
  "UPDATE Student SET creationDeviceId = deviceId, creationDeviceFp = deviceFp WHERE (creationDeviceId IS NULL OR creationDeviceId = '') AND ((deviceId IS NOT NULL AND deviceId != '' AND deviceId NOT IN ('null','undefined','dev_null','none')) OR (deviceFp IS NOT NULL AND deviceFp != '' AND deviceFp NOT IN ('null','undefined')))",
  'UPDATE Student SET allowAllDevices = 0 WHERE allowAllDevices IS NULL',
  'UPDATE Video SET price = 0 WHERE price IS NULL',
  'UPDATE Exam SET passScore = 50 WHERE passScore IS NULL',
  'UPDATE ExamResult SET score = 0 WHERE score IS NULL',
  'UPDATE ExamResult SET maxScore = 100 WHERE maxScore IS NULL',
  'UPDATE Payment SET amount = 0 WHERE amount IS NULL',
]

/* ============================================================
 * 2026-و23 — الفهارس الناقصة (بيئة SQLite مش بتعمل فهارس تلقائية
 * للـ Foreign Keys) — لوحة «طلابي» كانت بتعمل count/groupBy على
 * StudentActivity و ExamResult بفل سكان على كل الصفوف. الفهارس دي
 * بتخلي الاستعلامات فورية مهما كبر حجم السجلات.
 * ============================================================ */
export var SCHEMA_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_student_activity_student ON StudentActivity(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_student_activity_action ON StudentActivity(studentId, action, createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_exam_result_student ON ExamResult(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_exam_result_exam ON ExamResult(examId)',
  'CREATE INDEX IF NOT EXISTS idx_student_status_grade ON Student(status, grade)',
  'CREATE INDEX IF NOT EXISTS idx_hw_result_student ON HomeworkResult(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_video_progress_student ON VideoProgress(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_student_created ON Student(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_activity_created ON StudentActivity(createdAt)',
  'CREATE INDEX IF NOT EXISTS idx_student_group ON Student(groupId)',
  'CREATE INDEX IF NOT EXISTS idx_vgs_video ON VideoGroupSchedule(videoId)',
  'CREATE INDEX IF NOT EXISTS idx_vgs_group ON VideoGroupSchedule(groupId)',
  'CREATE INDEX IF NOT EXISTS idx_parent_student ON Parent(studentId)',
  'CREATE INDEX IF NOT EXISTS idx_notification_student ON Notification(studentId, read)',
  'CREATE INDEX IF NOT EXISTS idx_notification_created ON Notification(createdAt)',
]

/* (2026-و66) الجداول الجديدة (ساحة التحدي + الخرائط الذهنية) دخلت CORE_TABLES
 * والبصمة اتبدّلت — نفس درس و38/و40/و43/و44/و45: من غير كده الجداول الجديدة
 * عمرها ما بتتعمل على Turso أول ريكوست بعد النشر */
export var CORE_TABLES = ['Admin', 'Student', 'StudentActivity', 'Video', 'Homework', 'Exam', 'ExamResult', 'Announcement', 'Discussion', 'SiteConfig', 'Media', 'VideoProgress', 'GalleryImage', 'Payment', 'VideoAccess', 'Complaint', 'Parent', 'ParentStudent', 'Book', 'Notification', 'BattleRoom', 'BattlePlayer', 'TeacherChallenge', 'ChallengeEntry', 'FlashcardScore', 'MindMap', 'ChallengeBankQuestion', 'ChallengeAttempt', 'FlashcardCard', 'Lesson', 'DeviceMessage', 'DailyInfo', 'PointsLedger', 'Brand', 'Category', 'Product', 'Order', 'OrderItem', 'PromoCode', 'SiteSetting', 'AdminUser', 'AuditLog']

/* (2026-و38) مفتاح البصمة اتبدل — البصمة القديمة كانت اتخزنت على الإنتاج
 * بعد ما كود و37 نزل (والجدول وقتها مش معمول لسه في CORE_TABLES فالترميم
 * اتخطى!) — وده كان سبب «حساب ولي أمر — حصلت مشكلة في إنشاء الحساب»:
 * جدول Parent مش موجود على Turso. بتغيير المفتاح أول ريكوست بعد النشر
 * بيعمل الفحص الكامل وينشئ أي جدول ناقص (Parent فوق كلهم). */
/* (2026-و40) مفتاح البصمة اتبدّل — جدول Book الجديد (الكتب والملازم) دخل
 * SCHEMA_TABLES + CORE_TABLES، وتغيير المفتاح بيضمن إن أول ريكوست بعد النشر
 * يعمل الفحص الكامل وينشئ الجدول على Turso (درس حادثة و38: جدول ناقص من
 * CORE_TABLES + بصمة قديمة = الجدول عمرك ما اتعمل على الإنتاج). */
/* (و43) مفتاح البصمة اتبدّل تاني — عمود Book.sourceUrl (الكتب بلينك خارجي)
 * دخل SCHEMA_TABLES + SCHEMA_COLUMNS، وتغيير المفتاح بيضمن إن أول ريكوست
 * بعد النشر يعمل الفحص الكامل وينفذ ALTER TABLE إضافة العمود على Turso
 * حتى لو الجدول نفسه موجود من و40 (درس حادثة و38/و40). */
/* (و44) مفتاح البصمة اتبدّل تالت — جدول Notification (الإشعارات) دخل
 * SCHEMA_TABLES + CORE_TABLES — نفس درس و38/و40: من غير تغيير المفتاح
 * الجدول الجديد عمرك ما بيتعمل على Turso بعد النشر. */
/* (و45) مفتاح البصمة اتبدّل رابع — عمود GalleryImage.thumbnail (صورة مصغرة
 * لفيديوهات المعرض) دخل SCHEMA_TABLES + SCHEMA_COLUMNS — نفس الدرس الموثق:
 * من غير البَمب العمود مش هيتضاف على Turso أول ريكوست بعد النشر. */
/* (2026-و68-إضافي) مفتاح البصمة اتبدّل خامس — عمودي TeacherChallenge.videoUrl
 * / videoType (فيديو المستر في التحدي) دخلوا SCHEMA_COLUMNS — نفس الدرس الموثق
 * و38/و40/و43/و44/و45: من غير تغيير المفتاح الـ ALTER مش هيشتغل على Turso. */
/* (و72) مفتاح البصمة اتغير — أعمدة السباق الفردي في BattleRoom/BattlePlayer
 * دخلوا SCHEMA_COLUMNS — نفس الدرس الموثق (و38/و40/و43/و45/و68): من غير
 * تغيير المفتاح الأعمدة الجديدة عمرها ما بتتضاف على قواعد موجودة. */
/* (و80) مفتاح البصمة اتبدّل سابع — (1) جدول ParentStudent (ولي الأمر بعدة أبناء) كان
 * دخل SCHEMA_TABLES في و79 من غير تغيير المفتاح — فممكن ما يكونش اتعمل على Turso!
 * (2) عمود Book.usage كان ناقص خالص من SCHEMA_COLUMNS. تغيير المفتاح بيضمن إن أول
 * ريكوست بعد النشر يعمل الفحص الكامل وينشئ الجدول والعمود على Turso (الدرس الموثق
 * و38/و40/و43/و45/و68/و72). */
/* (و89) مفتاح البصمة اتبدّل تامن — جدول ParentPushSubscription (اشتراكات
 * إشعارات Web Push لولي الأمر) دخل SCHEMA_TABLES — نفس الدرس الموثق
 * و38/و40/و43/و45/و68/و72/و80: من غير تغيير المفتاح الجدول مش هيتعمل على
 * قواعد Turso الموجودة أول ريكوست بعد النشر. */
var SCHEMA_HASH_KEY = 'schema_heal_hash_v3_sec'

/* ============================================================
 * 2026-و23 — **إصلاح بطء المنصة** (طلب المستر: «المنصة بطيئة، تسجيل
 * الدخول وطلابي بياخدوا وقت عقبال ما يحملوا»):
 * الجذر: كل إقلاع سيرفر (cold start على Vercel) كان بيشغّل الدورة
 * الكاملة: 48 محاولة ALTER TABLE (بتفشل كلها بـ duplicate) + ~21
 * UPDATE — يعني ~70 استعلام متسلسل على Turso بيضيفوا 2-4 ثواني على
 * أول طلب بعد كل إقلاع. الحل: بصمة (هاش) لبنية الجداول والأعمدة
 * والفهارس متخزنة في SiteConfig — لو البصمة مطابقة → تخطي كل حاجة
 * (استعلام واحد بس)، ولو اتغيرت البنية مستقبلًا → البصمة تتغير
 * والترميم بيشغّل لوحده من غير صيانة يدوية.
 * ============================================================ */
import { createHash } from 'crypto'

/* ============================================================
 * 2026-و30 — تسريع أول دخول (طلب المستر: «لما يجي يدخل الطفل الأولاني
 * بيقعد وقت... لو تقدر سرعه»):
 * (1) الترميم الكامل كان ~80 استعلام متسلسل على Turso (كل واحد =
 *     roundtrip شبكة) = 10-14 ثانية على أول طلب بعد كل نشر — بقوا
 *     **متوازيين** على دفعات = ~2 ثانية.
 * (2) ميمو على مستوى الموديول: بعد أول نجاح في نفس الـ instance
 *     مفيش حتى استعلام البصمة — الدوال بترجع فورًا.
 * ============================================================ */
var _schemaVerifiedInProcess = false

function currentSchemaHash(): string {
  var joined = SCHEMA_TABLES.join('||') + '##' +
    SCHEMA_COLUMNS.map(function (c) { return c.join('.') }).join('|') + '##' +
    SCHEMA_FIXES.join('##') + '##' +
    SCHEMA_INDEXES.join('##')
  return createHash('md5').update(joined).digest('hex').substring(0, 12)
}

/* تنفيذ استعلام متسامح: بيجرب مرتين (الدفعة المتوازية ممكن تصطدم بـ
   busy لحظي) وبيتجاهل duplicate/already exists — والفشل الحقيقي
   بيتسجل في النتايج من غير ما يبوّظ الباقي */
async function execTolerant(client: any, sql: string, meta: any, results: any[]) {
  for (var attempt = 0; attempt < 2; attempt++) {
    try {
      await client.execute(sql)
      if (results) results.push(Object.assign({ ok: true }, meta))
      return
    } catch (e: any) {
      var msg = String((e && e.message) || '')
      if (msg.indexOf('duplicate') !== -1 || msg.indexOf('already exists') !== -1) return
      if (attempt === 0) { await new Promise(function (r) { setTimeout(r, 250) }); continue }
      if (results) results.push(Object.assign({ ok: false, error: msg }, meta))
    }
  }
}

export async function ensureSchema(client: any, opts?: { force?: boolean }) {
  var force = !!(opts && opts.force)
  var results: any[] = []

  /* المسار الأسرع: الـ instance ده اتأكد من السكيما قبل كده → صفر استعلامات */
  if (!force && _schemaVerifiedInProcess) {
    return { missing: [], repaired: false, skipped: true, memo: true, results: [] }
  }

  /* المسار السريع: البصمة متخزنة ومطابقة → مفيش أي ترميم محتاج
     (استعلام واحد بدل ~70 — ده اللي هيخلي الدخول ولوحة الطلاب فورًا) */
  if (!force) {
    try {
      var flagRes = await client.execute({
        sql: 'SELECT value FROM SiteConfig WHERE key = ? LIMIT 1',
        args: [SCHEMA_HASH_KEY],
      })
      var stored = flagRes && flagRes.rows && flagRes.rows.length > 0 ? String(flagRes.rows[0].value || '') : ''
      if (stored && stored === currentSchemaHash()) {
        _schemaVerifiedInProcess = true
        return { missing: [], repaired: false, skipped: true, results: [] }
      }
    } catch (e) {
      // لو الجدول نفسه مش موجود (قاعدة جديدة) → الدورة الكاملة تحت
    }
  }

  // Which core tables already exist?
  var existing: string[] = []
  try {
    var res = await client.execute("SELECT name FROM sqlite_master WHERE type='table'")
    for (var i = 0; i < res.rows.length; i++) existing.push(String(res.rows[i].name))
  } catch (e) {}

  var missing = CORE_TABLES.filter(function (t) { return existing.indexOf(t) === -1 })

  // Only run DDL when something is actually missing (or when forced by explicit setup)
  var tablesToRun = (missing.length > 0 || force) ? SCHEMA_TABLES : []
  // (2026-و30) الجداول متوازية — مستقلة عن بعض (IF NOT EXISTS)
  await Promise.all(tablesToRun.map(function (sql) {
    var name = sql.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1]
    return execTolerant(client, sql, { table: name }, results)
  }))

  // Columns (tolerant of duplicates) — (2026-و30) على دفعات متوازية بدل تسلسلي
  var CHUNK = 8
  for (var k = 0; k < SCHEMA_COLUMNS.length; k += CHUNK) {
    await Promise.all(SCHEMA_COLUMNS.slice(k, k + CHUNK).map(function (c) {
      var sql = 'ALTER TABLE ' + c[0] + ' ADD COLUMN ' + c[1] + ' ' + c[2] + ' ' + c[3]
      return execTolerant(client, sql, { table: c[0], column: c[1] }, results)
    }))
  }

  // NULL fixes — (2026-و30) متوازية (كلها idempotent)
  await Promise.all(SCHEMA_FIXES.map(function (sql) {
    return client.execute(sql).catch(function () {})
  }))

  // Indexes (idempotent — CREATE INDEX IF NOT EXISTS) — متوازية
  await Promise.all(SCHEMA_INDEXES.map(function (sql) {
    return execTolerant(client, sql, { index: sql }, results)
  }))

  _schemaVerifiedInProcess = true

  // تخزين بصمة البنية — الإقلاعات الجاية بتتخطى الترميم كله
  try {
    var hash = currentSchemaHash()
    try {
      await client.execute({ sql: 'UPDATE SiteConfig SET value = ?, updatedAt = CURRENT_TIMESTAMP WHERE key = ?', args: [hash, SCHEMA_HASH_KEY] })
    } catch (uErr) {
      try {
        await client.execute({ sql: 'INSERT INTO SiteConfig (id, key, value) VALUES (?, ?, ?)', args: ['sch' + hash + Date.now().toString(36), SCHEMA_HASH_KEY, hash] })
      } catch (iErr) {}
    }
  } catch (hErr) {}

  return { missing, repaired: missing.length > 0, results }
}
