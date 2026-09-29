# Relationship Diagram

面向小说和电视剧的公开人物关系图谱。读者可以按已阅读章节或已观看集数控制剧透边界，并通过 Cytoscape 互动图或语义列表浏览人物、阵营与关系。

项目采用 Skill 驱动的数据生产边界：仓库内 Codex Skill 负责研究和生成来源可追溯的完整作品快照，`graph:data` CLI 负责确定性校验与受保护写入，Nuxt 应用负责版本化保存、公开投影和渲染。项目没有管理后台、用户注册或登录界面。

## 当前能力

- `/` 展示当前快照对应的公开作品目录，支持按作品名搜索。
- `/works/:slug` 使用全视口关系图工作台，不重复显示作品页 masthead。
- `/list` 展示可阅读书目，`/list/:slug` 全屏阅读章节正文并查看关系图，不保存阅读进度。
- 进度模式按人物和关系的出现、揭示与生效单元过滤剧透；切换完整模式前需要明确确认。
- `/works/:slug` 的图谱进度、布局和人物聚焦同步到 URL；每部作品的图谱进度在浏览器本地存储中尽力保存。
- 支持互动图/语义列表、阵营布局/自由布局、人物搜索、阵营多选和关系类型多选。
- 单击人物或关系会聚焦其上下文，再次单击取消聚焦；双击才打开 Nuxt UI Slideover 详情，关闭详情后保留图中焦点。
- Cytoscape 与 fCoSE 按需加载；稠密图或缺少完整坐标时自动布局，也可以从工具栏重新整理，并支持键盘 `F` 自适应视图。
- 公开 API 只返回当前快照的公开投影，不暴露研究来源和证据。
- PostgreSQL 使用 `works` 与 `work_snapshots` 两张表保存当前指针和不可变版本。
- `graph:data export/import` 支持以单部作品为单位导出可无损快照和派生 Cytoscape elements，再通过受保护 API 安全导入。

当前实现状态、最近质量门禁与环境阻断见 [Development Status](docs/DEVELOPMENT_STATUS.md)。

## 架构边界

```mermaid
flowchart LR
    Skill[work-graph-data Skill] --> CLI[graph:data CLI]
    CLI --> ContentAPI[Protected Content API]
    CLI <--> Portable[Git-ignored data/ export]
    ContentAPI --> PG[(PostgreSQL snapshots)]
    PG --> PublicAPI[Public API]
    PublicAPI --> DTO[WorkGraphDTO]
    DTO --> Projection[projectGraph]
    Projection --> Graph[Cytoscape]
    Projection --> List[Semantic list]
```

AI 只生成领域快照，不生成 Cytoscape 专用 ID、classes、compound nodes 或样式。公开 repository 从当前 `WorkSnapshotInput` 移除 `sources` 和 `evidence`，再构造 `WorkGraphDTO`；只有 `graph:data export` 可以通过仓库适配层派生 Cytoscape elements。

核心契约：

- [`work-snapshot.schema.ts`](app/features/graph/work-snapshot.schema.ts)：私有完整快照、引用、安全和容量限制。
- [`graph.schema.ts`](app/features/graph/graph.schema.ts)：公开图谱、筛选状态和关系类型。
- [`projection.ts`](app/features/graph/projection.ts)：进度、防剧透、筛选和人物聚焦。
- [`cytoscape-elements.ts`](app/features/graph/cytoscape-elements.ts)：领域图谱到 Cytoscape elements 的唯一适配层。
- [`0001-skill-driven-content-production.md`](docs/adr/0001-skill-driven-content-production.md)：内容生产边界的架构决策。

## 技术栈

| 领域 | 当前实现 |
| --- | --- |
| Web | Nuxt 4、Vue 3、TypeScript |
| UI | Nuxt UI 4、Tailwind CSS 4、Lucide 图标 |
| 图谱 | Cytoscape.js、fCoSE |
| 校验 | Zod 4 |
| 数据库 | PostgreSQL 17、Drizzle ORM/Kit、JSONB |
| 测试 | Vitest、Nuxt Test Utils、Vue Test Utils、Playwright |

## 本地开发

### 首次启动

开始前请安装：

- Node.js 22（与 CI 一致）
- pnpm 10.29.3
- Docker Desktop（推荐）

> [!IMPORTANT]
> 应用依赖 PostgreSQL。本地日常开发请使用 `pnpm dev:local`；`pnpm dev` 只启动 Nuxt，要求数据库已经可用，否则访问页面时 `/api/works` 会因为无法连接 `127.0.0.1:5432` 而报错。

在仓库根目录按顺序执行以下步骤。

1. 安装依赖：

```bash
pnpm install --frozen-lockfile
```

2. 创建本地环境变量文件：

如果已经有 `.env`，跳过这一步，不要覆盖现有配置。

```bash
cp .env.example .env
```

示例配置会让应用连接 Compose 提供的开发数据库 `relationship_diagram`。

3. 打开 Docker Desktop，等待 Docker Engine 启动完成，然后一键启动本地数据库、执行迁移并启动 Nuxt：

```bash
pnpm dev:local
```

该命令会创建或复用固定名称的数据库卷，等待 PostgreSQL 通过健康检查，应用尚未执行的数据库迁移，然后启动 Nuxt。迁移可以重复安全执行，也能确保拉取包含新迁移的代码后数据库结构保持最新。

浏览器打开 `http://localhost:3000`。全新数据库还没有作品数据，因此页面会显示空目录，这是正常现象；需要通过 Skill 和 `graph:data create` 写入首个完整快照后才会出现作品。

以后日常启动仍然使用同一个命令：

```bash
pnpm dev:local
```

Compose 只容器化 PostgreSQL，Nuxt 仍直接运行在宿主机。

### 数据库说明

Compose 将 PostgreSQL 17 暴露在 `127.0.0.1:5432`，把数据保存在固定名称的外部卷 `relationship-diagram-postgres-data`，并在首次创建空卷时初始化开发库 `relationship_diagram` 和隔离测试库 `relationship_diagram_test`。普通 `docker compose down`、`docker compose down --volumes`、容器重建或仓库目录改名都会继续复用该卷，不会删除其中的数据。

停止本地服务：

```bash
docker compose down
```

不要手动执行 `docker volume rm relationship-diagram-postgres-data`，否则会删除本地数据库数据。关闭 Docker Desktop 后，公开 API、内容 CLI、集成测试和 E2E 都无法正常运行；已启动的 Nuxt 进程本身可能仍在，但读取作品会失败。

如果不用 Compose，也可以连接本机或托管的 PostgreSQL 17。先在 `.env` 中把 `DATABASE_URL` 和 `TEST_DATABASE_URL` 改为实际连接地址；使用本机命令行创建默认数据库时可执行：

```bash
createdb -h 127.0.0.1 -U postgres relationship_diagram
createdb -h 127.0.0.1 -U postgres relationship_diagram_test
```

应用迁移：

```bash
pnpm db:migrate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm db:migrate
```

### 常见启动问题

- `connect ECONNREFUSED 127.0.0.1:5432`：PostgreSQL 没有运行。打开 Docker Desktop，执行 `docker compose up -d --wait db`，确认 `docker compose ps` 显示 `healthy` 后刷新页面。
- `relation "works" does not exist`：数据库已经启动，但还没有应用迁移。执行 `pnpm db:migrate`。
- `port is already allocated` 或端口 `5432` 被占用：已有 PostgreSQL 或其他服务占用了端口。停止冲突服务，或者改用该 PostgreSQL 并同步修改 `.env` 中的连接地址。
- 页面正常打开但作品目录为空：全新数据库的预期状态，不是启动失败。

Playwright Chromium 只在运行 E2E 时需要安装。部署产物是 Nitro `node-server`，当前没有应用 Dockerfile。

### 环境变量

| 变量 | 用途 |
| --- | --- |
| `DATABASE_URL` | 应用和 Drizzle 使用的 PostgreSQL URL |
| `READING_DATA_DIR` | 服务端本地阅读 ZIP 目录，默认 `reading-data/` |
| `TEST_DATABASE_URL` | 集成测试和 E2E 使用的隔离测试库 URL |
| `RELATIONSHIP_API_BASE_URL` | `graph:data` 请求的应用基址 |
| `RELATIONSHIP_API_KEY` | 所有 `/api/content/works` 路由的 Bearer key |
| `CONTENT_SNAPSHOT_RETENTION` | 每部作品保留的不可变快照数，范围 2–100，默认 10 |
| `DATABASE_POOL_MAX` | 可选连接池上限；Vercel 默认 1，长驻 Node 默认 5 |
| `DATABASE_IDLE_TIMEOUT_SECONDS` | 可选空闲连接超时，默认 20 秒 |

复制 [`.env.example`](.env.example) 后替换示例密钥。不要提交真实密钥，也不要把内容 API key 写入 Prompt、快照、URL 或日志。

## 使用 AI Skill 生产内容

仓库 Skill 位于 [`.agents/skills/work-graph-data/SKILL.md`](.agents/skills/work-graph-data/SKILL.md)。它负责确认准确作品或改编范围、研究来源、生成包含 evidence 的完整快照、调用 CLI，并验证公开图谱。

第一次创建作品时，直接参考[一句话使用 `$work-graph-data`](docs/creating-work-graph-data.md)。

更新会先读取当前完整快照并保留稳定 key；提交的是完整替换快照，不是局部 patch。远程创建、更新或导入必须先展示目标和摘要并获得确认；删除必须显式确认完全一致的 `slug`。

## API

### 公开只读 API

| 方法与路径 | 返回内容 |
| --- | --- |
| `GET /api/works` | 当前公开作品摘要列表 |
| `GET /api/works/:slug/graph` | 当前 `WorkGraphDTO` 和 revision ETag |
| `GET /api/works/:slug/characters/:key` | 当前 revision 的人物详情 |
| `GET /api/works/:slug/relationships/:key` | 当前 revision 的关系详情 |

公开响应允许短期缓存；图谱和详情通过强 ETag 支持条件请求。详情端点可以使用 `If-Match` 拒绝已经过期的 revision。

### 受保护内容 API

所有请求必须发送 `Authorization: Bearer <RELATIONSHIP_API_KEY>`，响应使用 `Cache-Control: no-store`。

| 方法与路径 | 作用 |
| --- | --- |
| `GET /api/content/works` | 列出作品和当前版本 |
| `POST /api/content/works` | 创建作品和 V1 完整快照 |
| `GET /api/content/works/:id` | 读取当前完整快照和 ETag |
| `PUT /api/content/works/:id` | 使用精确 `If-Match` 创建下一版本 |
| `DELETE /api/content/works/:id` | 使用 ETag 和 `X-Confirm-Work-Slug` 永久删除 |
| `GET /api/content/works/:id/versions` | 列出保留版本 |
| `GET /api/content/works/:id/versions/:version` | 读取指定版本 |

应用没有浏览器管理端；正常内容操作应通过 Skill 和 CLI，而不是手写 HTTP 请求或直接操作数据库。

### 前端调用方式

- 目录页和作品页直接使用 Nuxt `useFetch` 请求公开 API，并在页面边界用 Zod 校验未知响应。
- 详情抽屉按当前选择使用 `$fetch` 请求人物或关系详情，并用 `If-Match` 绑定作品页持有的 revision。
- 浏览器端目前没有通用 API SDK；公开读取保持在调用页面或详情组件内。受保护内容 API 则统一封装在 `scripts/graph-data/client.ts`，只供 CLI 使用。

## `graph:data` CLI

```bash
pnpm graph:data validate --file snapshot.json
pnpm graph:data list
pnpm graph:data get --slug three-body --out current.json
pnpm graph:data create --file snapshot.json
pnpm graph:data update --slug three-body --file snapshot.json
pnpm graph:data export --slug three-body
pnpm graph:data import --slug three-body
pnpm graph:data versions --slug three-body
pnpm graph:data delete --slug three-body --confirm three-body
```

CLI 从进程环境和项目 `.env` 读取 `RELATIONSHIP_API_BASE_URL` 与 `RELATIONSHIP_API_KEY`，进程环境优先。只有 `localhost`、`127.0.0.1` 和 `::1` 被视为本地；远程创建、更新和导入还需要 `--confirm-write`。

### 本地导入与导出

`graph:data export --slug <slug>` 导出该作品的当前版本，并覆盖生成：

```text
data/<slug>/snapshot.json    可无损导入的完整 WorkSnapshotInput
data/<slug>/cytoscape.json   完整图、阵营布局的 Cytoscape elements 数组
```

`snapshot.json` 包含私有的 Sources 和 Evidence Links，是导入时的权威文件；`cytoscape.json` 不包含这些字段，可以直接作为 `cytoscape({ elements })` 的 `elements` 参数。整个 `data/` 目录已被 Git 忽略，不要提交其中的来源材料。

`graph:data import --slug <slug>` 会先校验 `data/<slug>/snapshot.json`，并要求文件内 slug 与命令参数完全一致。目标不存在时创建，存在时使用当前 ETag 安全替换；成功后重新生成两份本地文件，避免快照与渲染数据不一致。首版仅处理单部作品的当前版本。

数据库备份面向整库灾难恢复，不能平替这种逐作品、可校验且带 ETag 并发保护的导入导出；反过来，`data/` 中的作品文件也不包含数据库元数据和全部历史版本，不能替代数据库备份。

## 章节阅读

### 页面与存储

- `/list` 显示数据库公开作品与服务端本地阅读包的交集。
- `/list/<slug>?chapter=<chapterId>` 指定章节，未指定时打开第一章。
- 左侧章节目录，右侧不透明正文覆盖关系图；收起正文查看图。手机目录使用抽屉。
- 不提供文件导入入口，不保存阅读进度，不在浏览器缓存正文。读取接口使用 `Cache-Control: no-store`，每次请求从 ZIP 读取章节。
- ZIP 放在运行应用的机器上，由 `READING_DATA_DIR` 指定，默认 `reading-data/<slug>.zip`。生产部署需携带此目录或挂载持久目录；图数据库备份不包含正文。

### 内容制作

使用 `$work-reading-data` 指定作品和原文版本，首次使用参见 [一句话创建阅读数据](docs/creating-work-reading-data.md)，制作流程见 [Skill](.agents/skills/work-reading-data/SKILL.md) 和 [阅读包契约](.agents/skills/work-reading-data/references/reading-package-contract.md)。正文原样整理，缺失时明确标记；关系图生产沿用 `$work-graph-data`，通过 `graph:data` 入库。

```sh
pnpm reading:data pack --manifest /tmp/work/manifest.json --content-dir /tmp/work --snapshot /tmp/work/snapshot.json --out /tmp/work/candidate.zip
pnpm reading:data validate --file /tmp/work/candidate.zip --snapshot /tmp/work/snapshot.json
```

省略 `--out` 时写入配置目录下的 `<slug>.zip`。命令校验后原子替换文件，不写数据库。`validate` 不带 `--snapshot` 时仅校验阅读包；带该参数时同时验证图关联。

关联使用 `work.readingEdition.key` 与按图单位排列的稳定 `chapterIds`，目录另存 `graphUnit`。修改关系或布局无需替换正文；更换原文版本或章节边界必须重新匹配。版本不一致时正文可读，图联动停用。损坏包不显示在列表中，直接访问返回 422；包缺失或无对应公开作品返回 404。

### 人物退场与剧透边界

人物可设置 `activeRanges: [{ from: 1, to: 3 }, { from: 7, to: 9 }]`，首尾包含，区间按顺序且不重叠。进度图同时要求人物已公开且处于活跃区间；人物隐藏时关联边隐藏，再入场时关系仍遵守自身有效期。旧数据未设置区间时保持累计显示，完整模式保留全部人物。

阅读第 N 章使用第 N−1 章结束的图；首章前为空图。阅读接口先投影，再移除完整简介、别名、来源、隐藏人物布局和未来活跃区间；详情仅展示名称和可见关系。名称、阵营名和关系标签仍需 Skill 按首次公开章节检查剧透。

### 只读 API

| 路径 | 内容 |
| --- | --- |
| `/api/reading` | 可阅读书目 |
| `/api/reading/<slug>` | 原文版本、目录、图关联状态 |
| `/api/reading/<slug>/chapters/<chapterId>` | 本章原文、当前目录和上一章结束的安全图 |

缺失原文的章节仍在目录中，`text` 为 `null`。正文和图独立存储，更新不构成跨存储事务；Skill 在两者保存并回读后才能报告成功。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev:local` | 启动本地 PostgreSQL、执行迁移并启动 Nuxt |
| `pnpm dev` | 仅启动 Nuxt 开发服务器，不管理数据库 |
| `pnpm build` | 构建 Nuxt/Nitro node-server 产物 |
| `pnpm generate` | 生成静态 Nuxt 产物 |
| `pnpm preview` | 预览生产构建 |
| `pnpm lint` | 运行 ESLint |
| `pnpm typecheck` | 运行 Nuxt TypeScript 检查 |
| `pnpm test` | 运行全部 Vitest 测试，不含 E2E |
| `pnpm test:watch` | 以 watch 模式运行 Vitest |
| `pnpm test:e2e` | 在桌面、平板和移动 Chromium 项目运行 Playwright |
| `pnpm db:generate` | 根据 Drizzle Schema 生成迁移 |
| `pnpm db:migrate` | 将迁移应用到 `DATABASE_URL` |
| `pnpm graph:data <command>` | 校验或管理完整作品快照 |
| `pnpm reading:data <command>` | 打包、校验本地阅读 ZIP 与图谱关联 |

E2E 启动器只接受回环地址上的 `relationship_diagram_test`，会先执行迁移，并在测试结束时清理自己的 fixture。不要将测试命令指向开发库或远程数据库。

## CI 与质量门禁

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) 在 push 和 pull request 时使用 Node.js 22、pnpm 10.29.3、PostgreSQL 17.8 和 Chromium，依次运行安装、迁移、lint、typecheck、Vitest、build 和 Playwright。

当前各门禁的最近验证结果和环境阻断见 [Development Status](docs/DEVELOPMENT_STATUS.md)，不要从历史测试数量推断当前状态。

## 文档索引

- [章节阅读：页面、存储与命令](#章节阅读)
- [首次使用 Skill 创建数据](docs/creating-work-graph-data.md)
- [首次使用 Skill 创建阅读数据](docs/creating-work-reading-data.md)
- [当前开发状态](docs/DEVELOPMENT_STATUS.md)
- [领域词汇](CONTEXT.md)
- [Skill 驱动内容生产 ADR](docs/adr/0001-skill-driven-content-production.md)
- [Agent 仓库指南](AGENTS.md)
