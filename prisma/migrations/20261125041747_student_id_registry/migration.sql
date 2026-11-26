-- CreateTable
CREATE TABLE "College" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Major" (
    "code" TEXT NOT NULL,
    "collegeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    PRIMARY KEY ("collegeCode", "code"),
    CONSTRAINT "Major_collegeCode_fkey" FOREIGN KEY ("collegeCode") REFERENCES "College" ("code") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentNo" TEXT,
    "authLevel" TEXT NOT NULL DEFAULT 'STUDENT',
    "role" TEXT NOT NULL DEFAULT 'USER',
    "nickname" TEXT NOT NULL,
    "nicknameLower" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "enrollYear" INTEGER,
    "collegeCode" TEXT,
    "collegeName" TEXT,
    "majorCode" TEXT,
    "majorName" TEXT,
    "classNo" INTEGER,
    "serialNo" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("authLevel", "collegeCode", "createdAt", "enrollYear", "id", "majorCode", "nickname", "nicknameLower", "passwordHash", "status", "studentNo") SELECT "authLevel", "collegeCode", "createdAt", "enrollYear", "id", "majorCode", "nickname", "nicknameLower", "passwordHash", "status", "studentNo" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_studentNo_key" ON "User"("studentNo");
CREATE UNIQUE INDEX "User_nicknameLower_key" ON "User"("nicknameLower");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
