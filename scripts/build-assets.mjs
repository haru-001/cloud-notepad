// 把 static/ 下的 app.css / app.js / clip.js 打包成 src/assets.js，由 Worker 直接内联输出。
// 这样改了样式和脚本后不用再依赖 jsDelivr CDN 的缓存刷新。修改 static/ 后执行：node scripts/build-assets.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = p => readFileSync(join(root, p), 'utf8').replace(/<\/(script|style)/gi, '<\\/$1')

const out = `// 自动生成，请勿手改。来源：static/css/app.css、static/js/app.js、static/js/clip.js
export const APP_CSS = ${JSON.stringify(read('static/css/app.css'))}
export const APP_JS = ${JSON.stringify(read('static/js/app.js'))}
export const CLIP_JS = ${JSON.stringify(read('static/js/clip.js'))}
`
writeFileSync(join(root, 'src/assets.js'), out)
console.log('src/assets.js generated')
