import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const TAGS: { name: string; slug: string; category: string }[] = [
  { name: "篮球", slug: "basketball", category: "运动" },
  { name: "足球", slug: "football", category: "运动" },
  { name: "羽毛球", slug: "badminton", category: "运动" },
  { name: "乒乓球", slug: "table-tennis", category: "运动" },
  { name: "健身", slug: "fitness", category: "运动" },
  { name: "跑步", slug: "running", category: "运动" },
  { name: "网球", slug: "tennis", category: "运动" },
  { name: "排球", slug: "volleyball", category: "运动" },

  { name: "拼车", slug: "carpool", category: "出行" },
  { name: "顺风车", slug: "hitchhike", category: "出行" },
  { name: "回家", slug: "go-home", category: "出行" },
  { name: "机场拼车", slug: "airport-carpool", category: "出行" },

  { name: "出片", slug: "photo-shoot", category: "兴趣" },
  { name: "摄影", slug: "photography", category: "兴趣" },
  { name: "桌游", slug: "board-game", category: "兴趣" },
  { name: "剧本杀", slug: "script-murder", category: "兴趣" },
  { name: "KTV", slug: "ktv", category: "兴趣" },
  { name: "看展", slug: "exhibition", category: "兴趣" },
  { name: "演唱会", slug: "concert", category: "兴趣" },

  { name: "自习搭子", slug: "study-buddy", category: "学习" },
  { name: "考研", slug: "postgrad-exam", category: "学习" },
  { name: "四六级", slug: "cet", category: "学习" },
  { name: "竞赛组队", slug: "competition-team", category: "学习" },
  { name: "项目合作", slug: "project-collab", category: "学习" },

  { name: "拼单", slug: "group-buy", category: "生活" },
  { name: "二手闲置", slug: "second-hand", category: "生活" },
  { name: "失物招领", slug: "lost-and-found", category: "生活" },
  { name: "食堂约饭", slug: "canteen", category: "生活" },
];

const DEFAULT_ANNOUNCEMENT =
  "此论坛用于需求匹配，发帖后带上标签，其他人发的同样标签的帖子会推送给你。\n" +
  "不发帖则不推送任何分散注意力的无关内容。\n" +
  "无吐槽吃瓜等娱乐内容。所以发帖请带标签。";

async function main() {
  for (const tag of TAGS) {
    await prisma.tag.upsert({
      where: { slug: tag.slug },
      update: { name: tag.name, category: tag.category },
      create: tag,
    });
  }
  console.log(`已写入 ${TAGS.length} 个标签`);

  const existing = await prisma.announcement.findFirst({
    where: { content: DEFAULT_ANNOUNCEMENT },
    select: { id: true },
  });
  if (!existing) {
    await prisma.announcement.create({ data: { content: DEFAULT_ANNOUNCEMENT } });
    console.log("已写入默认公告");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
