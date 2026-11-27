-- AlterTable：新增管理员可见的帖子序号（可空，下面回填历史数据）
ALTER TABLE "Post" ADD COLUMN "serialNo" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Post_serialNo_key" ON "Post"("serialNo");

-- CreateTable：帖子序号生成器（单行表，id 恒为 1）
CREATE TABLE "PostSequence" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1,
    "value" INTEGER NOT NULL DEFAULT 0
);

-- 回填历史帖子的序号（按 rowid 即插入顺序，保证唯一）
UPDATE "Post" SET "serialNo" = (
    SELECT COUNT(*) FROM "Post" p2 WHERE p2.rowid <= "Post".rowid
);

-- 初始化序号计数器，使新帖子从现有数量之后继续递增
INSERT INTO "PostSequence" ("id", "value") VALUES (1, (SELECT COUNT(*) FROM "Post"));

-- CreateTable：用户从匹配列表中移除的帖子（只影响自己的视图）
CREATE TABLE "DismissedPost" (
    "userId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("userId", "postId"),
    CONSTRAINT "DismissedPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DismissedPost_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DismissedPost_userId_idx" ON "DismissedPost"("userId");
