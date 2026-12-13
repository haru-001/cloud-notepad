# Cloud Notepad — D1 版（整理后的源码）

部署用的还是**一个文件**：`dist/worker.js`，直接粘到 Cloudflare Worker 编辑器里即可（绑定名不变：`DB` = D1，`NOTES` / `SHARE` = KV，变量 `SCN_SALT`、`SCN_SECRET`，可选 `SCN_GUARD_PW`、`ADMIN_KEY`）。

## 目录
| 文件 | 内容 |
| --- | --- |
| `src/app.js` | 服务器端：页面模板、存储层（D1/KV）、历史版本、后台 API、路由 |
| `src/_vendor.js` | 打包进来的第三方库（dayjs、cookie、jwt、itty-router），一般不用动 |
| `src/ui/ui.js` | 编辑页的全部前端功能（原来那行 14 万字的字符串） |
| `src/ui/ui.css` | 编辑页样式 |
| `src/ui/admin.html` | `/haru` 后台页面 |
| `src/ui/text.json` | 界面文字（中/英） |
| `src/ui/toolbar.json` `starter.json` `topbar-actions.json` | 工具栏、空白模板、顶栏按钮的 HTML |
| `src/ui/examples.json` `symbols.json` | 模板示例、彩色符号 |
| `build.mjs` | 把上面拼成 `dist/worker.js` |

## 修改流程
1. 改 `src/` 里对应的文件（不用再手动转义 JSON 字符串）
2. `node build.mjs`
3. 把 `dist/worker.js` 粘贴部署

## 这一版相对 1.js 的改动
- 新增：Alt+1~6 设为 1~6 级标题（同级再按取消，可多行）
- 新增：顶栏「导出」按钮（Markdown 笔记 .md，普通笔记 .txt）
- 新增：设置/修改密码、打开加密笔记改用页面内弹窗，不再用浏览器 prompt；设密码后自动登录，不会出现「保存失败，请刷新」
- 省 D1 rows_read：后台统计合并扫描、列表按修改时间走索引、历史版本数只统计当前页、切回后台标签页不再整体刷新、搜索防抖加长
