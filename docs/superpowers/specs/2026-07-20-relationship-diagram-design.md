# AI 人物关系图谱设计

日期：2026-07-20
状态：已确认；公开图谱与管理端工程基础已完成，内容运营与 AI 阶段待实施

## 1. 目标与范围

本项目提供面向电视剧和小说的人物关系图谱。公开用户浏览已经发布的人物、阵营和关系，并可按集数或章节控制剧透范围；管理员通过 AI 联网搜索生成结构化草稿，人工审核后发布，并可基于已发布版本继续补充和更新。

首期范围：

- 单部作品 10～100 个人物。
- 公开页面只读取已发布版本。
- 默认防剧透，可主动确认查看完整关系。
- 管理员通过 AI 搜索、结构化抽取、人工校对和版本发布生产内容。
- 人物关系使用 Cytoscape.js 展示，同时提供人物和关系列表作为移动端及无障碍替代视图。
- 支持 Node.js 容器和 Vercel 等 Node Serverless 运行环境，不以 Edge Runtime 为目标。

首期不包含：

- 访客触发 AI 生成或提交内容。
- 多人实时协同编辑。
- 小说全文抓取、全文存储、向量数据库或完整 RAG 知识库。
- 未经管理员确认的 AI 内容自动发布。
- 原生移动客户端。

## 2. 技术决策

- 应用框架：Nuxt 4、Vue 3、TypeScript。
- UI：Nuxt UI、Tailwind CSS。
- 图谱渲染：Cytoscape.js。
- AI：Vercel AI SDK，模型供应商通过适配器切换。
- 搜索：AI SDK Provider Tool 或独立搜索服务，通过统一 `SearchProvider` 接口接入。
- 结构校验：Zod；AI 结构化输出和应用 API 共用 Schema。
- 数据库：PostgreSQL。
- ORM 与迁移：Drizzle ORM、Drizzle Kit。
- 鉴权：Better Auth、Drizzle PostgreSQL 适配器；关闭公开注册。
- 测试：Vitest、Nuxt Test Utils、Playwright。

系统分为两个独立子系统，并通过统一的 `WorkGraphDTO` 连接：

1. 公开图谱浏览：读取发布快照、执行防剧透投影并渲染 Cytoscape 图谱。
2. 管理员内容生产：识别作品、搜索来源、AI 抽取、人工审核、版本发布和后续更新。

## 3. 总体架构

```text
公开用户
  ↓
Nuxt 公开页面 ──→ Published Graph API ──→ 当前发布快照
  ↓                                           ↑
Cytoscape 适配层                              │ 原子发布
                                              │
管理员                                        │
  ↓                                           │
Nuxt 管理页面 ──→ Admin API ──→ AI 生成管线 ──→ 草稿快照
                         │           │
                         │           ├── ModelProvider
                         │           └── SearchProvider
                         ↓
                    PostgreSQL
```

核心边界：

- 页面只组合组件，不包含图谱业务规则。
- 防剧透、筛选、版本 Diff 和 GraphPatch 是纯 TypeScript 领域逻辑。
- Cytoscape.js 封装在客户端组件和适配器内，不渗透到数据库模型。
- AI 不直接写入已发布表，只能产生结构化草稿或 `GraphPatch`。
- 管理端 API 全部通过服务端管理员鉴权。

## 4. 页面与模块

### 4.1 公开页面

#### `/`

作品入口页，仅展示已发布作品，支持按名称搜索。作品卡展示名称、类型、年份、封面、人物数量和最新版本。

#### `/works/[slug]`

人物关系图谱页包含：

- 作品标题、简介和版本信息。
- 人物搜索。
- 阵营与关系类型筛选。
- 阵营布局与自由关系布局切换。
- Cytoscape 图谱画布。
- 人物或关系详情面板。
- 集数或章节控制条。
- “完整关系”剧透确认。
- 人物列表和关系列表替代视图。

公开交互：

- 首次进入时选择已看到的集数或章节，并在本地保存选择。
- 点击人物时突出其一跳关系，其他节点淡化。
- 双击人物进入临时同心聚焦布局，退出后恢复已发布布局。
- 点击关系边时加载关系说明和来源依据。
- 集数、聚焦人物、布局和筛选条件同步到 URL 查询参数。
- 移动端将右侧详情面板转换为底部抽屉。

### 4.2 管理页面

#### `/admin/login`

管理员登录。关闭公开注册，首个管理员由初始化脚本创建。

#### `/admin/works`

显示作品、当前发布版本、草稿版本、最近 AI 任务、人物数量和关系数量。

#### `/admin/works/new`

输入作品名称，可补充类型、年份或作者。AI 搜索候选作品后，管理员必须确认具体作品版本，避免同名作品、小说与改编剧或不同翻拍版本被错误合并。

#### `/admin/generations/[runId]`

展示阶段式生成进度、已保存结果、错误、重试和终止操作。页面关闭后可从数据库检查点恢复。

#### `/admin/works/[id]/revisions/[revisionId]`

审核工作台包含作品信息、人物、阵营、关系、来源、版本差异、图谱预览和发布检查。管理员可人工新增、编辑、合并或删除实体，并确认 AI 草稿。

## 5. AI 内容生产管线

采用证据优先的多阶段管线：

```text
输入作品名
  → 搜索候选并识别作品
  → 管理员确认作品版本
  → 收集来源与引用信息
  → 抽取人物、别名和阵营
  → 分批抽取关系与剧情阶段
  → 归并别名和重复人物
  → 一致性校验
  → 创建草稿快照
  → 人工审核与布局预览
  → 发布
```

服务端接口：

```ts
interface ModelProvider {
  generateStructured<T>(request: StructuredRequest<T>): Promise<T>
}

interface SearchProvider {
  search(request: SearchRequest): Promise<SearchResult[]>
}
```

AI SDK 的结构化结果必须完整生成并通过 Zod 验证后才能进入业务草稿。流式部分对象只用于展示进度，不写入正式业务表。

每个生成步骤具有唯一幂等键、独立输入和结构化输出、执行租约、状态、错误、模型、搜索供应商、Token 用量、耗时和重试次数。自动重试最多两次，之后转人工处理。

为了兼容 Serverless，每次请求只执行一个有时间上限的阶段：

```http
POST /api/admin/generations/:id/steps/next
```

长驻 Node 环境以后可增加 Worker，但必须复用相同步骤处理器和状态机。

## 6. 数据库与版本模型

### 6.1 主要表

| 表 | 职责 |
| --- | --- |
| `works` | 作品主体、slug、类型、年份和当前发布版本 |
| `work_revisions` | 草稿、审核中、已发布和归档快照 |
| `factions` | 某版本中的家族、组织或阵营 |
| `characters` | 某版本的人物、别名、简介和剧情时间信息 |
| `relationships` | 某版本的人物关系、方向、强度和有效区间 |
| `sources` | 来源 URL、标题、域名、检索时间和短摘要 |
| `evidence_links` | 人物或关系与来源依据的关联 |
| `graph_layouts` | 某版本和布局模式下的稳定节点坐标 |
| `generation_runs` | 一次新增或更新任务的整体状态 |
| `generation_steps` | AI 阶段检查点、输出、错误和重试信息 |
| Better Auth 表 | 用户、会话、账户和验证数据 |

核心唯一约束和索引：

- `works.slug` 唯一。
- `characters(revision_id, stable_key)` 唯一。
- `factions(revision_id, stable_key)` 唯一。
- `relationships(revision_id, stable_key)` 唯一。
- `generation_steps(run_id, step_key)` 唯一。
- 为 `work_revisions(work_id, status)`、关系两端、任务状态和来源 URL 建立索引。

### 6.2 快照版本

已发布版本不可变。`works.current_published_revision_id` 指向公开页面使用的快照。发布操作在数据库事务中完成。

创建更新时：

1. 从当前已发布版本复制一个新草稿快照。
2. AI 生成以稳定键为目标的 `GraphPatch`。
3. TypeScript 领域服务验证并应用补丁。
4. 管理员审核新增、修改和删除 Diff。
5. 发布新版本并保留旧版本。

补丁操作包括 `addCharacter`、`updateCharacter`、`addRelationship`、`updateRelationship` 和 `removeRelationship`。AI 无权直接执行数据库更新。

## 7. 关系与剧透模型

```ts
interface GraphRelationshipDTO {
  key: string
  sourceKey: string
  targetKey: string
  type: RelationshipType
  label: string
  directed: boolean
  strength: 1 | 2 | 3
  activeFrom: number
  activeTo?: number
  revealedAt: number
  summary?: string
}
```

- `activeFrom` 和 `activeTo` 表示关系在故事世界中的存续区间。
- `revealedAt` 表示读者或观众何时知道这段关系，是默认防剧透过滤依据。
- 完整关系模式显示整部作品中出现过的全部人物和关系，不使用 `revealedAt`、`activeFrom` 或 `activeTo` 过滤；时间区间仍保留在关系详情中，已经结束的关系使用历史关系样式区分。
- AI 生成关系必须至少关联一个来源依据才能发布。

发布前阻断：关系引用不存在的人物、稳定键重复、起始时间大于结束时间、时间超出作品范围、AI 关系没有来源、存在未审核项目或 Schema 错误，或者草稿的基础版本已经过期。

## 8. Cytoscape 数据契约

数据库保持领域语义，渲染通过显式转换完成：

```text
PostgreSQL 快照
  → WorkGraphDTO
  → projectGraph(viewState)
  → ProjectedGraph
  → toCytoscapeElements()
  → Cytoscape elements
```

### 8.1 领域 DTO

```ts
interface WorkGraphDTO {
  schemaVersion: 1
  work: {
    id: string
    slug: string
    title: string
    unitType: 'episode' | 'chapter'
    totalUnits: number
  }
  revision: {
    id: string
    version: number
  }
  factions: GraphFactionDTO[]
  characters: GraphCharacterDTO[]
  relationships: GraphRelationshipDTO[]
  layout?: GraphLayoutDTO
}

interface GraphFactionDTO {
  key: string
  name: string
  description?: string
  order: number
}

interface GraphCharacterDTO {
  key: string
  name: string
  aliases: string[]
  summary: string
  avatarUrl?: string
  factionKey?: string
  importance: 1 | 2 | 3
  introducedAt: number
  revealedAt: number
}

interface GraphLayoutDTO {
  mode: 'faction' | 'free'
  positions: Record<string, { x: number; y: number }>
}
```

### 8.2 Cytoscape 标识规则

- 人物节点：`character:<stableKey>`。
- 阵营复合节点：`faction:<stableKey>`。
- 关系边：`relationship:<stableKey>`。
- 所有 ID 是全局唯一字符串。
- `source` 和 `target` 必须引用当前 elements 中存在的人物节点。
- 样式类由适配器生成，不存入数据库。
- 来源、长文本和 AI 日志不进入 Cytoscape elements，详情按需加载。

阵营视图由适配器生成复合父节点和人物 `parent`；自由关系视图不生成 `parent`。领域数据无需变化。

### 8.3 图谱投影

进度模式只显示已在所选集数或章节揭示、处于有效区间、两端人物可见且满足筛选条件的人物和关系。完整关系模式经过剧透确认后显示全部人物和整部作品中出现过的全部关系，集数滑块不再参与过滤；关系详情仍展示其有效区间，已经结束的关系使用历史关系样式。

### 8.4 稳定布局

管理员发布前为完整图谱计算并保存节点坐标。公开页面切换集数时只改变显隐，不重跑完整布局，以保持用户的空间记忆。人物聚焦可以临时使用同心布局，退出后恢复保存坐标。

## 9. API 轮廓

公开接口：

```http
GET /api/works
GET /api/works/:slug/graph
GET /api/works/:slug/characters/:characterKey
GET /api/works/:slug/relationships/:relationshipKey
```

管理员接口：

```http
POST /api/admin/generations
GET  /api/admin/generations/:id
POST /api/admin/generations/:id/steps/next
POST /api/admin/generations/:id/cancel

GET   /api/admin/works/:id/revisions/:revisionId
PATCH /api/admin/works/:id/revisions/:revisionId
GET   /api/admin/works/:id/revisions/:revisionId/diff
PUT   /api/admin/works/:id/revisions/:revisionId/layout
POST  /api/admin/works/:id/revisions/:revisionId/validate
POST  /api/admin/works/:id/revisions/:revisionId/publish
```

人物和关系编辑接口按资源拆分；不得提供绕过验证直接修改已发布版本的端点。

## 10. 异常与恢复

- 作品搜索有歧义时停在候选确认，不自动选择。
- 搜索来源不足时保留任务和已获得来源，允许补充搜索。
- AI Schema 校验失败时重试当前批次，而非整个任务。
- 同名人物通过别名归并步骤处理；无法确认的合并进入人工审核。
- 任务请求使用数据库租约防止并发执行；过期租约可安全接管。
- 发布冲突通过 `baseRevisionId` 检测，禁止覆盖较新的发布版本。
- 模型或搜索供应商不可用时保留检查点，可更换 Provider 后继续。
- 公开图谱加载失败时保留作品信息，提供重试和列表视图。

## 11. 安全

- Better Auth 关闭公开注册；管理员角色在服务端校验。
- 会话 Cookie 使用 `HttpOnly`、`Secure` 和 `SameSite`。
- 登录、AI 生成和发布接口分别限流。
- 模型、搜索和数据库密钥只存在于服务端运行配置。
- AI 工具没有发布权限，发布必须是管理员的独立操作。
- 模型输出通过 Zod 和领域规则双重验证。
- 网页内容被视为不可信数据，不允许改变系统提示、工具权限或发布状态。
- 网页读取仅允许 HTTP/HTTPS，阻止私网、环回和云元数据地址，限制重定向、体积、时间和内容类型。
- 不保存完整受版权保护网页，只保存 URL、标题、摘要和必要的短证据。
- 不用 `v-html` 直接渲染 AI 或网页内容。

## 12. 性能与缓存

首期性能样本为 100 个人物和 500 条当前可见关系：

- 图谱 API 返回轻量 DTO，不包含完整证据和 AI 日志。
- 人物与关系详情按需加载。
- 发布快照响应按 revision ID 缓存并提供 ETag。
- Cytoscape 客户端懒加载，头像通过 Nuxt Image 生成缩略图并懒加载。
- 集数切换在浏览器内执行投影，不重新请求完整图谱。
- 保存完整图谱布局，避免进入页面时反复运行力导向计算。
- 超过可读边数时，默认仅显示主要关系，其他关系通过筛选或人物聚焦访问。

验收目标：数据加载后的集数切换约 100ms 内完成；100 人图谱保持流畅平移、缩放和点击；不同集数下节点位置稳定；公开图谱响应压缩后目标不超过约 500KB；发布版本切换具有事务一致性。

## 13. 测试策略

### 单元测试

- Zod Schema 和领域校验。
- 剧透投影与关系时间区间。
- 人物别名归并。
- GraphPatch 应用和版本 Diff。
- Cytoscape elements 转换。
- 节点 ID 唯一性、边端点完整性和复合节点 `parent`。
- 布局保存和恢复。

### 集成测试

- PostgreSQL 与 Drizzle 仓储。
- 生成步骤幂等、失败恢复和并发租约。
- 草稿复制、版本冲突和发布事务。
- 未审核或无证据数据禁止发布。
- 管理员接口鉴权。
- 公开接口仅返回当前已发布版本。

### 组件测试

- 集数控制和剧透确认。
- 搜索、筛选、列表替代视图和详情抽屉。
- 生成进度、失败重试和恢复。
- 版本差异审核和发布前校验。

### 端到端测试

使用假的 ModelProvider 和 SearchProvider，避免费用与外部不稳定：

1. 管理员登录。
2. 搜索并确认作品。
3. 完成多阶段生成。
4. 人工修改关系。
5. 保存布局并发布 V1。
6. 公开页面按集数查看且无提前剧透。
7. 发起更新、审核 Diff 并发布 V2。
8. 验证 V1 保留且公开页面原子切换到 V2。

另设固定 100 人、500 条关系性能样本，并对人物／关系列表模式运行键盘和无障碍检查。

## 14. 可观测性

每次 AI 任务记录任务与步骤状态、模型与搜索供应商、Token 用量、可获得的成本信息、来源与实体数量、阶段耗时、重试次数、错误代码、基础 revision ID 和草稿 revision ID。日志不得包含密钥、完整网页、管理员密码或会话令牌。

## 15. 完成标准

- 管理员可从作品名开始生成带来源的结构化草稿。
- 生成任务可以在页面关闭或单步失败后继续。
- 管理员可人工修改、查看版本 Diff、预览图谱并发布。
- AI 无法直接修改已发布数据。
- 公开用户只能读取当前发布版本。
- 防剧透模式正确过滤人物和关系，完整模式必须显式确认。
- Cytoscape elements 满足唯一 ID、有效端点和稳定布局约束。
- 发布新版本后旧版本仍保留且可以追溯。
- 关键单元、集成、组件和端到端测试通过。
