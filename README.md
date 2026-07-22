# Relationship Diagram

面向电视剧和小说的公开人物关系图谱：按观看集数或阅读章节控制剧透范围，并通过互动关系图和语义列表浏览人物、阵营与关系。

当前已经完成**公开图谱与线性多版本管理闭环**：管理员可创建 V1、预览并提交 JSON 快照、校验和发布，随后从当前发布版本克隆 V2、查看差异与历史并原子切换公开版本。AI 内容生产管线尚未实现。详细状态见 [开发进度](docs/DEVELOPMENT_STATUS.md)。

## 已实现能力

- 只展示当前已发布版本的作品目录，支持按作品名搜索。
- 按集数或章节过滤尚未揭示、尚未生效或已经结束的人物关系；查看完整关系前需要显式确认。
- 支持人物搜索、阵营筛选、关系类型筛选、人物一跳聚焦，以及阵营/自由布局切换。
- 使用 Cytoscape.js 按需渲染互动图谱，支持两种已保存布局、加载失败重试，并提供键盘可操作的语义列表替代视图。
- 按需读取人物和关系详情，通过 revision ETag 防止图谱与详情跨版本混用。
- 将进度保存到本地，并把进度、布局和聚焦人物同步到 URL 查询参数。
- 提供响应式公开页面、加载/空数据/错误状态及基础无障碍交互。
- 通过 Better Auth 提供禁用公开注册的单管理员会话，并提供幂等管理员初始化脚本。
- 使用服务端 `requireAdmin()`、安全内部跳转和 PostgreSQL 原子固定窗口限流保护管理入口。
- 提供 `/admin/works` 内容工作台；每部作品最多有一个草稿/审核版本，已发布和历史版本只读。
- 支持 1 MiB 有界 JSON 快照预览、稳定 key Diff、警告确认、乐观内容锁及事务化提交。
- 从当前发布快照完整克隆后续版本，包含作品资料、阵营、人物、关系、来源、证据和双布局。
- 发布时重新校验并原子归档旧版本、更新公开指针和公开作品资料；失败不会留下部分写入。
- 在 GitHub Actions 中运行冻结依赖安装、迁移、lint、类型检查、单测、构建和桌面/平板/移动 E2E。

## 技术栈

| 领域 | 技术 |
| --- | --- |
| Web | Nuxt 4、Vue 3、TypeScript |
| UI | Nuxt UI 4、Tailwind CSS 4 |
| 图谱 | Cytoscape.js |
| 数据校验 | Zod |
| 数据库 | PostgreSQL 17、Drizzle ORM、Drizzle Kit |
| 认证 | Better Auth、PostgreSQL 会话、服务端角色校验 |
| 测试 | Vitest、Nuxt Test Utils、Vue Test Utils、Playwright |

## 系统架构

公开运行时的数据流如下：

```mermaid
flowchart LR
    PG[(PostgreSQL)] --> Repo[Published repository]
    Repo --> API[Nuxt public API]
    API --> Parse[Zod WorkGraphDTO validation]
    Parse --> Project[Spoiler-safe projection]
    Project --> Adapt[Cytoscape adapter]
    Adapt --> Canvas[Cytoscape canvas]
    Project --> List[Semantic list fallback]
```

只有 `works.currentPublishedRevisionId` 指向、且状态为 `published` 的同作品 revision 才能通过公开 repository。服务端组装 DTO 时执行 Zod 校验，页面收到数据后再次校验。`projectGraph()` 是构造带品牌类型 `ProjectedGraph` 的唯一公开边界；Cytoscape 适配器和语义列表都只接收投影后的图谱，避免绕过剧透过滤。

核心实现见 [图谱 Schema](app/features/graph/graph.schema.ts)、[剧透投影](app/features/graph/projection.ts)、[Cytoscape 适配器](app/features/graph/cytoscape-elements.ts) 和 [公开 repository](server/features/works/public-work.repository.ts)。

管理端写入链路如下：

```mermaid
flowchart LR
    Login[Admin login] --> Guard[requireAdmin]
    Guard --> Draft[One active draft/review]
    Draft --> Preview[Bounded JSON preview + Diff]
    Preview --> Commit[Atomic snapshot commit]
    Commit --> Validate[Validation + warning acknowledgement]
    Validate --> Publish[Atomic publish transaction]
    Publish --> Pointer[Public revision pointer]
```

页面中间件只改善导航体验；所有管理 API 都在服务端调用 `requireAdmin()`，写操作携带 `contentVersion` 防止覆盖并发修改。

## 数据与版本流程

作品数据按 revision 保存完整快照，状态依次为 `draft`、`review`、`published`、`archived`。首次创建得到 V1 草稿；只有当前发布版本可以克隆为下一个单调递增版本。已发布/归档版本不可修改，同一作品最多存在一个 `draft` 或 `review`。

作品标题、slug 等公开资料也属于 revision 快照。草稿修改不会提前泄漏到公开 V1；发布事务成功后才同步 `works` 的公开资料和 `currentPublishedRevisionId`。发布基础版本过期、内容锁过期或公开 slug 冲突时，事务整体回滚。

人物、阵营和关系在每个 revision 内使用稳定 key；公开 repository 跟随作品的发布指针，按确定顺序组装 `WorkGraphDTO`。图谱响应携带 revision ETag，详情读取使用相同 revision 作为强前置条件：

```mermaid
sequenceDiagram
    participant Page as Work page
    participant Detail as Detail API
    participant Repo as Published repository
    Page->>Detail: GET entity + strong If-Match revision ETag
    Detail->>Repo: Read current published revision
    alt Revision matches
        Repo-->>Detail: Published WorkGraphDTO snapshot
        Detail->>Detail: Select entity and map public detail DTO
        Detail-->>Page: 200 + matching revision
    else Revision changed
        Detail-->>Page: 412 Precondition Failed
        Page->>Page: Clear selection and cache-bust refresh graph
    end
```

客户端还会校验详情响应中的 revision；即使缓存或中间层返回异常内容，revision A 的图谱也不会渲染 revision B 的详情。收到 `412` 或检测到 revision 不一致时，页面会清除当前选择，并用 cache-buster 重新读取图谱。

## 本地开发

### 环境要求

- 满足 Nuxt 4 要求的 Node.js 运行时
- pnpm
- Docker 与 Docker Compose
- 运行 E2E 测试时需要 Playwright Chromium

### 安装与环境变量

```bash
pnpm install
cp .env.example .env
```

`.env.example` 默认把开发库和测试库都配置到本机回环地址，并列出 Better Auth、管理员初始化和可信代理开关。生产环境应使用独立高熵 secret；只有当代理会覆盖并清洗 `X-Forwarded-For` 时才可启用 `AUTH_TRUST_X_FORWARDED_FOR=true`。

### 启动 PostgreSQL

```bash
docker compose up -d
```

容器将 PostgreSQL 绑定到 `127.0.0.1:5432`，首次初始化时创建 `relationship_diagram` 和隔离的 `relationship_diagram_test` 数据库。

### 迁移开发库和测试库

```bash
pnpm db:migrate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm db:migrate
```

测试代码会拒绝非回环地址或名称不是 `relationship_diagram_test` 的测试数据库，避免误清理其他数据。

### 启动 Nuxt

```bash
pnpm dev
```

应用默认访问地址是 `http://localhost:3000`。全新数据库的公开目录为空；创建管理员后从 `/admin/login` 登录，并在 `/admin/works` 新建作品和发布 V1。

创建唯一管理员：

```bash
ADMIN_BOOTSTRAP_PASSWORD='replace-with-a-strong-password' \
  pnpm admin:create -- --email admin@example.com --name 'Administrator'
```

脚本会自动读取仓库根目录的 `.env`，命令行显式设置的同名变量优先。公开注册始终关闭；重复使用同一邮箱执行脚本会返回已有管理员，不会创建第二个管理员。

### 管理版本工作流

1. 在 `/admin/works` 创建空 V1 草稿。
2. 粘贴完整 JSON 目标快照并预览 Diff；确认删除项和服务器警告后写入。
3. 运行校验、提交审核并确认全部发布警告，再发布 V1。
4. 在作品目录点击“基于 vN 创建草稿”，编辑并发布 V2；版本账本可打开只读历史。

导入体最大 1 MiB，最多 200 个人物、2,000 条关系、2,000 个来源和 5,000 条证据，并限制嵌套深度和纯文本字段。遇到 `content_version_conflict` 时重新读取版本并重新预览；遇到 `base_revision_conflict` 时放弃旧草稿，基于新的当前发布版本重新创建。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 启动 Nuxt 开发服务器 |
| `pnpm build` | 构建生产版本 |
| `pnpm preview` | 本地预览生产构建 |
| `pnpm generate` | 生成静态输出 |
| `pnpm lint` | 运行 ESLint |
| `pnpm typecheck` | 运行 Nuxt TypeScript 类型检查 |
| `pnpm test` | 单次运行 Vitest 测试（不含 E2E） |
| `pnpm test:watch` | 以 watch 模式运行 Vitest |
| `pnpm test:e2e` | 运行 Playwright Chromium 桌面、平板与移动端 E2E 测试 |
| `pnpm db:generate` | 根据 Drizzle Schema 生成迁移文件 |
| `pnpm db:migrate` | 对 `DATABASE_URL` 指向的数据库执行迁移 |
| `pnpm admin:create -- --email …` | 使用环境变量中的密码创建唯一管理员 |

首次运行 E2E 前可用 `pnpm exec playwright install chromium` 安装浏览器。数据库相关测试要求 PostgreSQL 容器已启动且测试库已迁移。

## 公开 API

| 方法与路径 | 返回内容与一致性 |
| --- | --- |
| `GET /api/works` | 当前已发布作品摘要列表 |
| `GET /api/works/:slug/graph` | 当前发布 revision 的 `WorkGraphDTO`；支持 revision ETag 和 `If-None-Match` |
| `GET /api/works/:slug/characters/:key` | 当前发布 revision 的人物详情 DTO；页面携带强 `If-Match` |
| `GET /api/works/:slug/relationships/:key` | 当前发布 revision 的关系详情 DTO；页面携带强 `If-Match` |

成功的公开响应使用 `Cache-Control: public, max-age=60, stale-while-revalidate=300`。图谱和实体详情的 ETag 格式为强校验器 `"revision-<revisionId>"`；详情请求中的强 `If-Match` 与当前发布 revision 不一致时返回 `412 Precondition Failed`。实现见 [公开 API 路由](server/api/works/) 和 [HTTP 缓存工具](server/utils/http-cache.ts)。

## 管理端认证与安全

- Better Auth 挂载在 `/api/auth/**`，邮箱密码登录开启、公开注册关闭。
- [`scripts/create-admin.ts`](scripts/create-admin.ts) 使用 Better Auth 的密码哈希路径，并由数据库部分唯一索引保证最多一个管理员。
- [`requireAdmin()`](server/utils/require-admin.ts) 是管理 API 的服务端授权边界；匿名请求返回 `401`，非管理员返回 `403`。
- 登录端点使用 PostgreSQL 原子限流桶；原始 IP 不入库，桶键使用 HMAC 摘要，超限返回 `429` 和 `Retry-After`。
- 内容变更、校验、克隆和发布 API 全部复用该服务端边界，并对导入/校验/发布分别限流。

## 图谱数据契约

权威契约保留在源码中，README 不复制字段定义：

- [图谱 Schema 与 `WorkGraphDTO` / `ProjectedGraph`](app/features/graph/graph.schema.ts)：负责结构、引用、稳定 key 和时间范围校验。
- [`projectGraph()` 投影](app/features/graph/projection.ts)：统一处理进度防剧透、筛选和人物聚焦，并构造 `ProjectedGraph`。
- [Cytoscape elements 适配器](app/features/graph/cytoscape-elements.ts)：把投影结果映射为节点、复合阵营节点和关系边。
- [公开详情 Schema](app/features/graph/public-detail.schema.ts)：校验按需加载的人物和关系详情。
- [数据库 Schema](server/database/schema.ts) 与 [公开 repository](server/features/works/public-work.repository.ts)：定义持久化快照，以及发布版本到公开 DTO 的映射。

数据边界的关键原则是：数据库保存领域语义，`projectGraph()` 负责可见性，Cytoscape 专用 ID、classes 和展示数据只在适配层生成。

## 测试

测试按职责分布：

- `tests/unit/`：图谱投影、Cytoscape 适配、数据库连接与测试库保护。
- `tests/integration/`：真实 PostgreSQL 上的发布快照、管理员认证和并发限流。
- `tests/nuxt/`：公开 API、页面状态、认证授权、组件交互和无障碍行为。
- `tests/performance/`：100 人物、500 关系参考图的投影性能。
- `tests/e2e/`：桌面、平板和移动端公开图谱、管理员登录，以及桌面 V1→V2 发布闭环。

日常验证可运行：

```bash
pnpm typecheck
pnpm test
pnpm test:e2e
```

E2E runner 会迁移测试库、写入隔离 fixture、启动本地 Nuxt 服务，并在结束后清理 fixture。

## 目录结构

```text
app/
  components/admin/           导入、发布检查、版本 Diff 与历史账本
  components/relationship/    关系图、工具栏、防剧透控件、详情与列表视图
  composables/                 URL、进度与管理端版本状态
  features/admin/              管理端 DTO 与安全跳转规则
  features/graph/             Schema、投影、Cytoscape 适配和样式
  pages/                       公开作品页面与管理工作台
server/
  api/auth/                   Better Auth Nitro handler
  api/admin/works/             受保护的作品、revision、导入和发布 API
  api/works/                   公开作品、图谱和实体详情 API
  auth/                       服务端 Better Auth 配置
  database/                   Drizzle 客户端与数据库 Schema
  features/import/             有界 JSON 解析、规范化、预览和提交
  features/revisions/          快照、Diff、校验、克隆和发布事务
  features/works/              发布快照 repository 与公开 DTO
  middleware/                 登录限流
  utils/                      HTTP 缓存、管理员守卫和数据库限流
drizzle/                      PostgreSQL 迁移文件
tests/                        单元、集成、Nuxt、性能与 E2E 测试
docs/superpowers/             设计规格与分阶段实施计划
```

## 当前限制

- 当前编辑入口以完整 JSON 目标快照为主，尚未提供人物/关系/证据的逐项表单编辑器和可视化拖拽布局编辑器。
- 没有 AI 搜索、结构化抽取、来源证据、草稿生成或任务恢复管线。
- 没有 seed 命令或内置演示作品；全新数据库需通过管理工作台录入。

## 后续规划

- [多版本内容闭环计划](docs/superpowers/plans/2026-07-21-multiversion-content-closure-plan.md)：V1/V2 JSON 工作流已完成；下一步是逐项表单编辑和可视化布局编辑。
- [AI 内容生产管线计划](docs/superpowers/plans/2026-07-20-ai-content-pipeline-plan.md)：作品识别、来源收集、结构化抽取、证据关联、实体归并、可恢复阶段任务和 `GraphPatch` 更新。**未实现。**

## 设计与实施文档

- [整体设计规格](docs/superpowers/specs/2026-07-20-relationship-diagram-design.md)
- [公开图谱基础实施计划](docs/superpowers/plans/2026-07-20-foundation-public-graph-plan.md)
- [管理端内容运营设计](docs/superpowers/specs/2026-07-21-admin-content-operations-design.md)
- [管理端工程与认证基础计划](docs/superpowers/plans/2026-07-21-admin-foundation-plan.md)
- [版本与 JSON 导入服务计划](docs/superpowers/plans/2026-07-21-revision-import-plan.md)
- [管理工作台与 V1/V2 发布计划](docs/superpowers/plans/2026-07-21-admin-workspace-plan.md)
- [AI 内容生产管线计划](docs/superpowers/plans/2026-07-20-ai-content-pipeline-plan.md)
