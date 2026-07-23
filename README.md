# Relationship Diagram

面向电视剧和小说的公开人物关系图谱：按观看集数或阅读章节控制剧透范围，并通过 Cytoscape 互动图和语义列表浏览人物、阵营与关系。

项目采用 **AI Skill 驱动的数据生产架构**：仓库内 Codex Skill 负责联网研究和生成完整领域快照，`graph:data` CLI 负责确定性校验与写入，应用负责版本化保存、公开投影和 Cytoscape 绘制。

## 当前能力

- 展示当前快照指向的公开作品目录，并支持作品名搜索。
- 按集数或章节过滤尚未揭示、尚未生效或已经结束的关系。
- 使用全视口图谱工作台；顶部以无背景、无边框的图标工具带紧凑显示进度、数量、阅读边界、展现方式与常驻内容探索，不重复展示作品标题。
- 支持人物查找、阵营/关系类型筛选、显式人物一跳聚焦和完整关系确认；按 `F` 可将当前图谱自适应到屏幕。
- 使用 Cytoscape.js 按需渲染图谱，并提供键盘可操作的语义列表。
- 支持预设布局、自动 CoSE 布局、容器自适应、加载重试及人物/关系 Slideover 详情；关闭详情不会改变原图投影与位置。
- 使用 revision ETag 避免图谱与详情跨版本混用。
- 使用 Zod 校验 AI/CLI/API 共用的完整作品快照。
- 使用 PostgreSQL JSONB 保存不可变快照；当前数据库基线仅包含 `works` 与 `work_snapshots`。

## 当前实施进度

| 领域 | 状态 |
| --- | --- |
| 公开目录、防剧透投影与 Cytoscape | 完成 |
| 完整快照 Schema、来源与证据契约 | 完成 |
| 两表 JSONB 数据库与干净迁移基线 | 完成 |
| JSONB 公开 repository | 完成 |
| 原子快照 CRUD 与有限版本历史 | 完成 |
| Bearer key 内容 API | 完成 |
| `graph:data` CLI | 完成 |
| 仓库内 Codex Skill | 完成 |
| CLI 到真实 Cytoscape 的 E2E 闭环 | 完成 |

详细进度见 [Development Status](docs/DEVELOPMENT_STATUS.md)。数据架构见 [Skill 驱动设计](docs/superpowers/specs/2026-07-22-skill-driven-graph-data-design.md)，图工作台见 [全屏工作台设计](docs/superpowers/specs/2026-07-23-fullscreen-graph-workspace-design.md)。

## 技术栈

| 领域 | 技术 |
| --- | --- |
| Web | Nuxt 4、Vue 3、TypeScript |
| UI | Nuxt UI 4、Tailwind CSS 4 |
| 图谱 | Cytoscape.js |
| 数据校验 | Zod |
| 数据库 | PostgreSQL 17、Drizzle ORM/Kit、JSONB |
| 测试 | Vitest、Nuxt Test Utils、Vue Test Utils、Playwright |

## 数据与渲染边界

```mermaid
flowchart LR
    Skill[Codex Skill] --> CLI[graph:data CLI]
    CLI --> API[Content API]
    API --> PG[(PostgreSQL snapshots)]
    PG --> Repo[Public repository]
    Repo --> DTO[WorkGraphDTO]
    DTO --> Project[projectGraph]
    Project --> Adapt[toCytoscapeElements]
    Adapt --> Canvas[Cytoscape]
    Project --> List[Semantic list]
```

AI 只生成领域快照，不生成 Cytoscape 专用 ID、classes 或 compound nodes。数据库保存作品资料、人物、阵营、关系、来源、证据和可选布局；公开 repository 会移除来源等私有字段，再构造 `WorkGraphDTO`。

核心契约位于：

- [`work-snapshot.schema.ts`](app/features/graph/work-snapshot.schema.ts)：AI/CLI/API 输入、引用和安全限制。
- [`graph.schema.ts`](app/features/graph/graph.schema.ts)：公开图谱 DTO。
- [`projection.ts`](app/features/graph/projection.ts)：进度、防剧透、筛选和聚焦。
- [`cytoscape-elements.ts`](app/features/graph/cytoscape-elements.ts)：领域图谱到 Cytoscape elements 的唯一适配层。

## 本地开发

### 环境要求

- 满足 Nuxt 4 要求的 Node.js 运行时
- pnpm
- Docker 与 Docker Compose
- Playwright Chromium（运行 E2E 时）

### 安装与数据库

```bash
pnpm install
cp .env.example .env
docker compose up -d
pnpm db:migrate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm db:migrate
```

开发库和测试库都绑定在回环地址。当前数据库采用只含 `works` 与 `work_snapshots` 的干净基线。

### 启动应用

```bash
pnpm dev
```

默认地址为 `http://localhost:3000`。全新数据库的作品目录为空，可使用 `graph:data create` 写入首个完整快照。

## 使用 AI Skill 生产内容

仓库内 Skill 位于 [`.agents/skills/work-graph-data/SKILL.md`](.agents/skills/work-graph-data/SKILL.md)。在 Codex 中提出“研究并创建/更新某部作品的关系图”等请求时，应使用该 Skill：它会先确认具体作品或改编版本，联网整理来源与证据，在系统临时目录生成完整 `WorkSnapshotInput`，通过 CLI 校验和写入，再验证公开 `WorkGraphDTO` 与 Cytoscape 渲染。

第一次创建作品时，直接参考[一句话使用 `$work-graph-data`](docs/creating-work-graph-data.md)。

创建前先启动本地应用并配置 `.env`：

```env
RELATIONSHIP_API_BASE_URL=http://localhost:3000
RELATIONSHIP_API_KEY=replace-with-a-high-entropy-secret
```

更新会先读取当前完整快照并保留稳定 key。远程创建/更新必须在展示目标和摘要后明确确认，并由 CLI 增加 `--confirm-write`；永久删除在任何环境都要求完全一致的 `--confirm <slug>`。中间快照不会提交到仓库，成功后清理，失败时保留临时路径用于诊断。

## 已提供的公开 API

| 方法与路径 | 返回内容 |
| --- | --- |
| `GET /api/works` | 当前公开作品摘要列表 |
| `GET /api/works/:slug/graph` | 当前 `WorkGraphDTO` 与 revision ETag |
| `GET /api/works/:slug/characters/:key` | 同 revision 的人物详情 |
| `GET /api/works/:slug/relationships/:key` | 同 revision 的关系详情 |

## 受保护的内容 API

所有请求必须发送 `Authorization: Bearer <RELATIONSHIP_API_KEY>`，响应禁止缓存且不开放浏览器跨域访问。

| 方法与路径 | 作用 |
| --- | --- |
| `GET /api/content/works` | 列出作品及当前版本 |
| `POST /api/content/works` | 创建作品和 V1 完整快照 |
| `GET /api/content/works/:id` | 读取当前完整快照与 ETag |
| `PUT /api/content/works/:id` | 使用精确 `If-Match` 创建下一版本 |
| `DELETE /api/content/works/:id` | 使用 ETag 与 `X-Confirm-Work-Slug` 永久删除 |
| `GET /api/content/works/:id/versions` | 列出保留的版本 |
| `GET /api/content/works/:id/versions/:version` | 读取指定版本 |

更新和删除必须使用读取响应中的强 ETag，例如 `If-Match: "revision-<snapshot-id>"`。默认保留每部作品最新 10 个不可变版本，可通过 `CONTENT_SNAPSHOT_RETENTION` 配置为 2–100。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 启动 Nuxt 开发服务器 |
| `pnpm build` | 构建生产版本 |
| `pnpm lint` | 运行 ESLint |
| `pnpm typecheck` | 运行 Nuxt TypeScript 类型检查 |
| `pnpm test` | 运行 Vitest（不含 E2E） |
| `pnpm test:watch` | 以 watch 模式运行 Vitest |
| `pnpm test:e2e` | 运行 Playwright |
| `pnpm db:generate` | 从 Drizzle Schema 生成迁移 |
| `pnpm db:migrate` | 应用数据库迁移 |
| `pnpm graph:data -- <command>` | 校验或管理完整图谱快照 |

常用 CLI 示例：

```bash
pnpm graph:data validate --file snapshot.json
pnpm graph:data list
pnpm graph:data get --slug three-body --out current.json
pnpm graph:data create --file snapshot.json
pnpm graph:data update --slug three-body --file snapshot.json
pnpm graph:data versions --slug three-body
pnpm graph:data delete --slug three-body --confirm three-body
```

CLI 从进程环境和项目 `.env` 读取 `RELATIONSHIP_API_BASE_URL` 与 `RELATIONSHIP_API_KEY`，进程环境优先。只有 `localhost`、`127.0.0.1` 和 `::1` 被视为本地；远程创建/更新必须增加 `--confirm-write`，永久删除在任何环境都必须提供完全一致的 `--confirm <slug>`。

## 测试策略

- 日常修改使用指定 ESLint 文件和指定/related Vitest 测试。
- 每个功能切片结束后运行 Nuxt typecheck。
- 最终验收运行全量 lint、typecheck、test、build 和 E2E。
- 数据库测试只允许连接回环地址上的 `relationship_diagram_test`。

自动化桌面 Chromium 闭环已验证：CLI 创建 V1 后真实 Cytoscape 显示 3 人物/2 关系；更新 V2 后显示 4 人物/3 关系且公开 ETag 改变；永久删除后公开页面进入缺失态。

Skill 真实验收使用 Jane Austen 1813 年小说 *Pride and Prejudice*：联网研究生成 5 个分组、8 个人物、10 条关系、4 个来源和 18 条证据；CLI 创建 V1 后公开 DTO 通过 Schema，未泄漏来源/证据，Cytoscape 实际绘制 8 节点/10 边且无保存坐标时完成 CoSE 自动布局。该 V1 保留在本地开发库，可访问 `/works/pride-and-prejudice` 查看。

## 目录结构

```text
app/
  components/relationship/   Cytoscape、紧凑工具带、详情与语义列表
  features/graph/             快照 Schema、公开 Schema、投影与适配器
  layouts/                    目录页默认布局与全屏图工作台布局
  pages/                      公开目录与作品图谱
server/
  api/content/works/          Bearer key 保护的快照 CRUD API
  api/works/                  公开只读 API
  database/                   Drizzle 客户端与两表 Schema
  features/content/           原子版本仓储、内容哈希与领域错误
  features/works/             当前快照到公开 DTO 的 repository
drizzle/                      新的干净迁移基线
.agents/skills/work-graph-data/ 作品研究与完整快照生成 Skill
tests/                        单元、集成、Nuxt、性能与 E2E 测试
docs/superpowers/             已确认设计与实施计划
```

## 当前维护重点

- 扩充真实作品内容时始终通过 Skill 与 CLI，不直接写数据库。
- 变更快照契约、公开投影或 Cytoscape 适配层时同步更新 Skill 参考资料和闭环测试。
- 日常使用增量 lint/typecheck/test；发布前执行全量质量门禁。
