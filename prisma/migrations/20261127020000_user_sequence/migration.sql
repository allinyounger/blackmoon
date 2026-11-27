-- 回填历史用户的序号（按 rowid 即注册顺序，保证唯一）
UPDATE "User" SET "serialNo" = (
    SELECT COUNT(*) FROM "User" u2 WHERE u2.rowid <= "User".rowid
) WHERE "serialNo" IS NULL;

-- CreateIndex：用户序号唯一
CREATE UNIQUE INDEX "User_serialNo_key" ON "User"("serialNo");

-- CreateTable：用户序号生成器（单行表，id 恒为 1）
CREATE TABLE "UserSequence" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
    "value" INTEGER NOT NULL DEFAULT 0
);

-- 初始化序号计数器，使新用户从现有数量之后继续递增
INSERT INTO "UserSequence" ("id", "value") VALUES (1, (SELECT COUNT(*) FROM "User"));
