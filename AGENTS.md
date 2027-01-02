# AGENTS.md

个人博客网站的前后端单体仓库。后端 Go + Gin + GORM(SQLite)，前端 Vue 3 + Vite。

## 仓库结构

```
├── server/              // 后端（Go）
│   ├── cmd/
│   │   ├── blog_server/       // HTTP 服务入口
│   │   └── article_converter/ // 文章转换 + 写库的命令行工具
│   ├── config/config.yaml     // 服务配置（端口、db 路径）
│   └── internal/
│       ├── controller/  // HTTP handler，解析参数、调 service、统一返回
│       ├── service/     // 业务逻辑，组装各 model 查询结果
│       ├── model/       // GORM 模型 + 数据库查询；db.go 负责连接/建表
│       ├── common/      // markdown 转换、正文预览提取、统一响应
│       ├── config/      // 配置结构与加载
│       └── router/      // 路由注册
├── web/                 // 前端（Vue 3 + Vite）
│   └── src/
│       ├── views/       // 页面级组件（每个路由一个）
│       ├── components/  // 复用组件（TopBar、SearchDialog、Pagination、ArticleList、CategoryCover、ContactLinks、WritingTrail）
│       ├── router/      // vue-router 配置
│       └── style.css    // 全局样式
├── script/
│   ├── common.sh          // 部署脚本公共部分：校验环境变量、封装密码登录
│   ├── deploy_blog.sh     // 博客部署：编译打包、上传解压、重启后端服务
│   └── deploy_article.sh  // 文章部署：打包上传 article 仓库，在服务器上转换写库
├── Makefile             // 交叉编译 + 前端构建 + 打包发布
└── README.md            // 部署说明（打包、Nginx、文章部署）
```

## 数据流

内容不是运行时从 markdown 渲染的，而是**离线预生成**：

1. 源目录下每个一级子目录是一个**分类**（分类名即目录名），目录内含各篇文章的 `.md` 文件、一张配图 `cover.svg` 和一个 `meta.yaml`（登记本分类下文章的标题、日期、标签，内容为数组，无 `category` / `files` 外层结构）。隐藏目录（如 `.git`）和没有 `meta.yaml` 的目录会跳过；**没有 `cover.svg` 的分类也整个跳过**，分类及其文章都不生成，以前生成过的产物会被清掉，运行结束时单独列出。
2. `article_converter -src <源目录> -out <html输出目录> -db <sqlite文件>` 扫描各分类目录读取 meta，对**真实存在**的 md 文件用 goldmark 转成 html 写入 `<out>/分类/标题.html`，把配图复制到 `<out>/分类/cover.svg`（绝对路径记在 `category.cover_path`），同时把分类 / 标签 / 文章 / 文章-标签关联**全量重建**写入 SQLite（事务内先清空各表再写入，见 [server/internal/model/sync.go](server/internal/model/sync.go)）。运行结束会汇总两类 meta 与 md 的不一致（meta 有登记但 md 缺失、md 存在但 meta 未登记）。
3. `blog_server` 提供 JSON 接口：文章元信息来自 SQLite，文章正文在请求时从 `article` 表记录的 html **绝对路径**读取。列表页摘要由 [server/internal/common/preview.go](server/internal/common/preview.go) 从 html 提取纯文本（跳过标题、图片、表格、代码块等）。

改动文章内容后需重新运行 `article_converter` 才会生效。

**草稿约定**：还没写完的文章，文件名以 `+` 开头（如 `+SQLite架构原理.md`），并且不登记到 `meta.yaml`。所以「md 文件未登记在 meta.yaml」的报告里出现 `+` 开头的文件是**正常的**，那是草稿，不需要去补登记。

**分类配图**：`cover.svg` 统一为等距线描风格，`viewBox="0 0 400 120"`，颜色一律写成 `var(--art-*, 浅色回退值)`，变量在 [web/src/style.css](web/src/style.css) 中按深浅色各定义一组。前端用 `components/CategoryCover.vue` 请求 `/api/category/cover` 并以源码内联，**不要**改成 `<img>`，否则变量不生效、无法跟随深浅色。

**裸链接自动识别**：正文里没写成 `[]()` 的链接也会渲染成可点击的 `a`。除 GFM linkify 本身覆盖的（URL 前是半角空格或行首），[server/internal/common/linkify.go](server/internal/common/linkify.go) 的 AST transformer 还补上了中文与全角标点紧贴 URL 的写法（`见https://a.com`、`（https://a.com）`）；行内代码、代码块、已有链接内部一律不动。两个有意为之的边界：不识别 `example.com` 这类既无协议也无 `www.` 的裸域名（与 `config.io`、句中的 `etc.com` 无法区分）；URL 里的 `_` / `*` 成对出现时会先被 emphasis 解析掉，这时**放弃**识别而不是生成截断的错误 href，需要链接就显式写 `[]()` 或在 URL 前留一个半角空格。外链（`http` / `https` / `ftp` 开头）由 renderer 统一补 `target="_blank" rel="noopener noreferrer"`。

> 这个缺口**不要**试着用 inline parser 去补：goldmark 只在 ASCII 标点、空白和行首处派发 inline parser（`util.IsPunct` 查表对 >= 0x80 的字节恒为 false），中文字符处根本不会调用，改 `Trigger()` 也没用——只能等 inline 解析完再遍历 AST。

**sitemap.xml** 同样是离线产物：给 converter 传 `-sitemap <输出路径> -c <配置文件>` 就会顺带生成（省略则不生成），站点根地址取配置的 `site.base_url`。收录首页、`/article`、`/category`、`/tag` 四个入口页与每篇文章 / 每个分类 / 每个标签的详情页；列表页翻页不改 URL、搜索页无固定内容，故都不收录。路径编码用 [server/internal/common/sitemap.go](server/internal/common/sitemap.go) 的 `common.EncodeURIComponent`，与前端 `router-link` 里的 `encodeURIComponent` 严格一致（**不要**换成 `url.PathEscape`，它保留 `$&+,:;=@`，会让同一页面出现两种 URL）。`robots.txt` 是前端静态文件 [web/public/robots.txt](web/public/robots.txt)，随 dist 部署；换域名要同时改配置和它里面的 Sitemap 地址。

搜索用的正文纯文本存在 `article.content` 列，也由 `article_converter` 写入（用 `common.HTMLToPlainText`，与摘要不同，它保留标题和代码块文字）。该列体积大且不返回给前端，**不需要正文的文章查询都要 `Omit("content")`**。旧数据库升级后必须重跑一次 converter，否则正文搜索恒为空——`blog_server` 启动时会检测并打印警告。

## 构建与运行

所有 Go 命令在 `server/` 目录下执行（module 根在此）。sqlite 驱动为纯 Go 实现（modernc.org/sqlite），构建时 `CGO_ENABLED=0`，支持交叉编译与静态二进制。

```bash
# 发布打包（在仓库根）：交叉编译后端 + 构建前端 dist，产出 blog.tar.gz
make                        # 等价于 make blog，默认目标平台 linux/amd64
make blog GOOS=darwin GOARCH=arm64   # 本机平台可覆盖 GOOS/GOARCH
make clean                  # 清理 blog/ 与 blog.tar.gz

# 本机开发：直接运行后端服务（默认读 config/config.yaml，端口 6000）
cd server && go run ./cmd/blog_server -c config/config.yaml

# 本机开发：转换文章并写库（-src/-out/-db 三个参数均必填）
cd server && go run ./cmd/article_converter -src ../../article -out output/html -db db/blog.db

# 顺带生成 sitemap.xml（-sitemap 与 -c 需一起给，站点根地址取配置的 site.base_url）
cd server && go run ./cmd/article_converter -src ../../article -out output/html -db db/blog.db \
    -sitemap output/sitemap.xml -c config/config.yaml

# 前端（在 web/ 下）
cd web && npm install
npm run dev                 # 开发服务器，接口代理到 localhost:6000
npm run build               # 生产构建到 web/dist
```

> 部署流程（打包、上传、解压、Nginx 配置、文章部署）见 [README.md](README.md)。
> Makefile 只有 `blog`（默认）和 `clean` 两个实际可用目标，`markdown_to_html`/`article_converter`/`blog_server`/`convert` 已不存在。

## 接口约定

- 统一响应结构 `{"code":0,"msg":"","data":{...}}`，用 [server/internal/common/response.go](server/internal/common/response.go) 的 `common.OK` / `common.Fail`。`code == 0` 为成功。
- 所有接口统一以 `/api` 前缀注册（见 [server/internal/router/router.go](server/internal/router/router.go)）。
- 现有接口：
  - `GET /api/article/list?page=` — 文章分页列表（page 从 0 开始）
  - `GET /api/article/recent` — 最近 `service.RecentSize`（10）篇文章 `list` 与全部文章数 `total`，无参数无分页，首页用
  - `GET /api/article/monthly` — 每个月的文章数 `list`（`month` 形如 `2026-12`、`count`，月份升序，只含有文章的月份），无参数，首页「写作足迹」用
  - `GET /api/article/detail?title=` — 文章详情（含 html 正文）
  - `GET /api/category/overview` — 各分类及文章数（按文章数降序，相同时按最新一篇文章的日期降序，再相同时按分类名升序），每项附带最近更新日期 `latest_date` 与最近 `service.CategoryRecentSize`（3）篇文章 `recent`（仅标题、日期），分类页卡片用
  - `GET /api/category/list?name=&page=` — 某分类下的文章分页
  - `GET /api/category/cover?name=` — 某分类的配图，成功时直接返回 svg 文件内容（`image/svg+xml`，不套统一响应结构），失败时仍是统一响应结构的 JSON
  - `GET /api/tag/overview` — 各标签及文章数（按标签名排序：数字→字母→汉字，字母不分大小写，汉字按拼音）
  - `GET /api/tag/list?name=&page=` — 某标签下的文章分页
  - `GET /api/search/overview?keyword=` — 搜索概览，分类 / 标签 / 标题 / 正文四类各返回前 `service.OverviewSize`（5）条与命中总数
  - `GET /api/search/list?keyword=&type=&page=` — 某一类的完整结果，`type` 为 `category`/`tag`/`title`/`content`；前两者一次返回全部，后两者分页
- 分页每页固定 `service.PageSize`（10 条），列表按日期倒序。
- 搜索为**子串匹配**：SQLite 的 `LIKE` 默认对 ASCII 大小写不敏感、对中文精确匹配，正好满足需求，不要额外套 `lower()`。关键词一律经 `common.LikePattern` 包装（内部做 `\ % _` 转义），SQL 需写 `ESCAPE '\'`。
- 前端 dev 环境靠 [web/vite.config.js](web/vite.config.js) 的 proxy 把接口转发到后端；**新增接口路径时必须同步在此登记**，否则会被前端 SPA 路由拦截。

## 约定与风格

- **代码注释与文档用中文**（现有代码、README 均为中文注释），保持一致。
- 后端分层清晰：controller 只做参数校验和响应，业务逻辑放 service，SQL / GORM 查询放 model；不要跨层。
- service 层查询列表时用 `enrichArticles` 统一填充分类名、标签、摘要等关联字段，新的文章列表接口应复用它。
- 「未找到」在 model 层返回 `(nil, nil)`，由上层转成对应的业务错误码，不要直接返回 gorm 的 ErrRecordNotFound。
- 前端每个路由对应一个 `views/*.vue`；列表页共用 `Pagination` 组件（数字分页，`page` 从 0 开始，`@change` 回传目标页）。
- 文章列表的渲染统一走 `components/ArticleList.vue`（标题、日期、分类、标签、摘要），文章页、分类 / 标签详情页、搜索结果页都用它；新增展示文章列表的页面复用该组件，不要再复制一遍模板和样式。`keyword` 只有搜索场景传，用于高亮。整行可点进文章（分类、标签仍各自跳转），悬停效果与首页列表一致，调整幅度时两处同步改。唯一例外是首页「最近的文章」：`HomeView.vue` 自带日期 / 标题与两行摘要 / 箭头三列、整行可点的列表，不显示分类和标签，窄屏改为单列。
- 首页各块滑到时渐显、只播一次，由 [web/src/reveal.js](web/src/reveal.js) 的 `v-reveal` 指令实现；新增的块写成 `<section v-reveal class="block">` 即可。三块各有自己的依次动画：足迹的柱子从左到右依次触发、各自从 0 升起；「最近的文章」不整体出现，标题和每篇文章各挂 `v-reveal.stagger`，同时滑到的从上到下错开播放；联系方式的格子随整块上移时依次由小放大。柱子和格子的动画由组件暴露的 `play()` 播放，经 `v-reveal` 的函数值在块出现时调用。块要等数据到了、高度定下来再渲染，否则列表撑开前下方的块会误判为已滑到。
- 首页最上方的「写作足迹」在 `components/WritingTrail.vue`：从第一篇文章的月份到当前月，每月一根柱子，空缺的月份由前端补零；鼠标移到或手指点到某月时，标题右侧显示该月篇数。接口取不到数据时整块不显示。
- 首页「联系方式」在 `components/ContactLinks.vue`，条目写在文件顶部的 `contacts` 数组（无 `href` 的是微信，点击在格子上方弹出二维码浮框），二维码图片为 `web/src/assets/contact/wechat-qr.png`；增减条目时要同步调整各断点的列数，避免留空格子。
- 搜索入口是 `components/SearchDialog.vue`（原生模态 `<dialog>` 浮层，由 `TopBar` 的图标和 `/`、`⌘K` / `Ctrl+K` 打开）：停止输入 500ms 后调 `/api/search/overview`，展示分类、标签、标题三类的命中总数与前 5 条，超过 5 条的给「更多」链接，正文只显示命中总数和「更多」、**不列出文章**；回车或点输入框右侧的放大镜按钮进入 `/search` 页看含正文的结果。
- 关键词高亮走 `HighlightText` 组件在前端切分渲染，**不要**让后端拼 `<mark>` 再 `v-html`：markdown 转换开了 `html.WithUnsafe()`，文章正文里可能有脚本，那样等于 XSS。
- 文章详情页因带 highlight.js 单独成 chunk，路由指向外壳 `ArticleDetailEntry.vue`：点击后立即切页显示「加载中」，再等 `ArticleDetailView.vue` 下载；首屏加载完后还会由 [web/src/articleDetail.js](web/src/articleDetail.js) 提前下载。**不要**在路由里直接 `() => import()` 详情页，否则 vue-router 等下载完才切换，手机上第一次点文章会像没反应。
- 404 页从 `web/src/assets/404/` 随机挑一张配图展示（svg / png / jpg / jpeg / gif / webp / avif，增删后需重新构建）。SVG 以源码内联，颜色应写成 `var(--text-hint, #808080)` 这类主题变量（带回退值）才能跟随深浅色；SVG 内的 class、id、`@keyframes` 名必须加文件专属前缀，避免污染页面样式。目录为空时退回纯文字 404。
- **蒙多彩蛋**：在首页鼠标悬停顶栏站点名时字母会抖动，按住 2 秒逐渐变紫，随后原地炸开变成蒙多医生，跳到主体左侧空白处（没有空白时为顶栏下的左上角）跑动、做动作，不进入顶栏和主体，可拖动，放下后改在新位置附近活动（半径为 `MundoPet.vue` 的 `ROAM`）；拖回站点名即变回文字，切换页面时保留、刷新后消失。长按逻辑在 `TopBar.vue`，共享状态在 `web/src/mundo/state.js`，按需加载在 `web/src/mundo/load.js`，three 场景在 `web/src/mundo/scene.js`，行为与变身动画在 `components/MundoPet.vue`。有写实（`real`）与像素（`pixel`，约为写实版 2/3 大小）两种画风，共用同一模型、动画与行为；**目前固定只出像素风**，写实风代码有意保留、不要当死代码删掉，把 `MundoPet.vue` 的 `SWITCHABLE` 改为 `true` 即恢复每次召唤轮换、双击原地切换（上次的画风记在 localStorage 的 `mundo-style`）；像素风由 `web/src/mundo/pixel.js` 的后处理实时生成（低分辨率 + 固定调色板 + 描边），没有单独的精灵图。three 和模型（gzip 后共约 0.6MB）**只在鼠标停在站点名上或按下时才并行下载**，不要在首屏代码里静态 import `scene.js`。模型 `web/src/assets/mundo/mundo.glb` 由 `web/scripts/trim-mundo.mjs` 从原始 glb 精简而来（去掉隐藏部件、法线、未用到的动画和不变的轨道，用法见脚本头部），代码里能播的只有其中保留的动画。
- 深浅色切换以按钮为圆心、由近及远渐变，动画途中再点会叠加一圈新的波纹，全部逻辑在 [web/src/theme.js](web/src/theme.js)：同一时刻只能有一个 view transition，故所有波纹共用一次过渡的新旧两张快照，按点击先后合成一个径向渐变遮罩，逐帧更新（时长 `EXPAND_MS`、渐变带宽 `BAND`）。主题图标在过渡期间用 `view-transition-name` 单独成层，否则变形动画会被遮罩盖住。过渡期间鼠标点击只会落到 `<html>`，靠坐标判断是否点中按钮。途中 `theme` 是最后一次点击要到达的主题，可能与 `<html data-theme>` 暂时不同。
- 顶栏栏目写在 `TopBar.vue` 顶部的 `NAV_ITEMS` 数组，宽屏平铺与窄屏菜单共用，增加栏目只改这里（另配路由和页面）。宽度小于 768px 时栏目收进顶栏最右侧的菜单按钮，主题和搜索图标始终留在外面；断点在脚本的 `NARROW` 与样式的 `@media` 各写一份，须同步修改。768px 下约可平铺 6 个两字栏目，再多或名称更长就调大断点。
- 顶栏、各页主体、页脚的最大宽度统一用 [web/src/style.css](web/src/style.css) 的 `--page-width`，新页面也用它，不要另写固定宽度。
- 字体在 [web/src/style.css](web/src/style.css) 定义为 `--font-sans`（全站默认）与 `--font-serif`（思源宋体，用于顶栏、文章列表的标题和摘要、首页各块标题、联系方式的名称、分类页卡片、标签页、搜索浮层与搜索结果页、文章详情页的标题、正文、表格和目录，以及文章标题下方的日期、分类和标签；各处日期、分类卡片的篇数和首页「全部 N 篇」也用它）。宋体由 `main.js` 动态引入 `@fontsource-variable/noto-serif-sc` 自托管，按字符分片、用到才下载，**不要**改成静态 import，否则约 150KB 的样式表会阻塞首屏；代码（含表格里的）和 mermaid 图不用宋体。
- 文章代码块由 `ArticleDetailView.vue` 的 `enhanceCodeBlocks` 处理：不论长短都显示行号，没有顶部工具栏；语言名、换行按钮和复制按钮浮在右上角，鼠标移入代码块才出现，触屏上常驻。超过 `VISIBLE_MAX_LINES`（30）行的只展示 30 行高，在代码块内部滚动；手机（含横屏）上再限制在屏幕高度的 70% 以内。换行按钮切换的是全站设置（记在 localStorage 的 `code-wrap`，默认不换行），所有代码块一起生效，图标表示当前状态；不换行也放得下、没有横向滚动条的代码块不显示该按钮。换行后由 `layoutCodeBlocks` 实测每个逻辑行占几行、在行号后补空行对齐，限高也按换行后的实际行数判断，宽度变化时重新计算。语言的显示名登记在同文件的 `LANG_NAMES`，未登记的按 markdown 里的原文显示。高亮用 highlight.js 的 `lib/common`，不在其中的语言要在该文件顶部另行引入并注册（`mysql`、`sqlite` 是 `sql` 的别名）；`redis`、`cypher` 没有现成语法，按纯文本显示。行号列横向滚动时固定在左侧（`position: sticky`）。
- 界面小字号统一用 [web/src/style.css](web/src/style.css) 的 `--fs-xs` / `--fs-sm` / `--fs-md` / `--fs-lg` 四档，不要另写相近的值；大标题、站点名、标签云、文章正文各自定义。日期一律用 [web/src/date.js](web/src/date.js) 的 `formatDate` 显示为 `2026.12.13`，样式统一为宋体、`--fs-sm`、`--text-hint` 色（该字体没有等宽数字，加 `tabular-nums` 无效）。
- 前端整体为浅色设计、已做移动端适配（viewport、流式布局、表格横向滚动、长内容断行）；改样式时注意别破坏窄屏表现。

## 验证改动

- 后端：`cd server && go build ./...` 必须通过。若涉及接口行为，起服务后用 `curl` 打对应路径核对返回（本机 6000 端口可能已被占用，可临时用别的端口起一个测试实例）。
- 前端：`cd web && npm run build` 必须通过。
