# Cloud Notepad（Cloudflare Workers + D1）

打开任意网址就是一页笔记，自动保存到 Cloudflare D1。

- 序号、格式刷、彩色符号、插入链接（自动获取网页名称）
- Alt+1 ~ Alt+6 设为一~六级标题，Alt+0 取消标题；再按一次同级别也会取消
- 历史版本、密码笔记、Markdown 预览
- 后台 `/haru`：搜索、排序、重命名、回收站、清除密码、下载备份、近 7 天写入

## 部署前准备

1. Cloudflare 后台 → 存储和数据库 → D1 → 新建数据库（已经有就跳过），记下数据库 ID。
2. 修改 `wrangler.toml`：
   - `name`：改成你现在 Worker 的名字（新部署可以随便起）。
   - `database_id`：填你的 D1 数据库 ID。全新部署可以删掉这一行，首次部署会自动创建数据库。
3. 表结构不用手动建，Worker 第一次访问时会自动创建。（想手动建：`npm run db:init`）

## 方式一：Cloudflare 连接 GitHub（推荐）

1. 把这个文件夹推到你自己的 GitHub 仓库（可以设为私有）。
2. Cloudflare 后台 → Workers 和 Pages → 创建 → 导入存储库，选这个仓库。
   - 如果是更新现有 Worker：进入该 Worker → 设置 → 构建 → 连接 Git 仓库。
3. 部署命令保持 `npx wrangler deploy`，构建命令留空。
4. Worker → 设置 → 变量和机密，确认有这几个（更新现有 Worker 时原来的会保留，不用动）：
   - `SCN_SALT`：密码加盐。**必须和原来的值完全一样**，否则设过密码的笔记会打不开
   - `SCN_SECRET`：一串随机字符（密码笔记登录用）
   - `ADMIN_KEY`：后台登录密钥（不填就用 SCN_SECRET）
5. 之后每次推送到 main 分支都会自动部署。

## 方式二：GitHub Actions

1. GitHub 仓库 → Settings → Secrets and variables → Actions：
   - Secrets：`CLOUDFLARE_API_TOKEN`（权限选「编辑 Cloudflare Workers」模板，再加 D1 编辑）、`CLOUDFLARE_ACCOUNT_ID`
   - Variables：`USE_GH_ACTIONS` = `true`
2. 推送到 main 即自动部署。`SCN_SALT`、`SCN_SECRET`、`ADMIN_KEY` 仍在 Cloudflare 后台设置。

两种方式选一种就行，同时开会重复部署。

## 本地调试

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

## 额度说明（免费版）

- D1 每天：写入 10 万行、读取 500 万行，UTC 0 点（北京时间 8 点）重置。
- 页面底部显示今日写入量，超过 90% 会暂停自动保存（手动保存仍可用）。
- 后台统计里的「历史版本」数量缓存 1 小时，点刷新按钮才重新统计。

## 注意

- 如果以前用过只存 KV 的旧版：请保留 KV 绑定（变量名 NOTES）。新版里没有的笔记打开时会自动从 KV 搬过来；后台「旧版核对」可以找出旧版后来又改过的笔记，点「全部同步」即可，新版原内容存进历史版本。
- 迁移完成后只用新版写笔记，不要再切回旧版编辑，否则两边又会不一致（需要时再做一次核对）。

- 笔记地址统一用一种写法存储（名字里带 + : ( ) & = 等符号也一样），新旧版 Cloudflare 运行时都能找到同一篇笔记。
- 如果后台提示「同一个名字存了两份」，点「全部合并」即可，合并前的内容保存在历史版本里。

- 已经从 KV 迁移到 D1 的数据都在 D1 里；没绑定 D1 时会退回读写 KV（绑定名 `NOTES`）。
- 部署后访问 `/haru` 进入后台 。
