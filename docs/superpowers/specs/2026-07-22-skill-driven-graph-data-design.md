# Skill 驱动的关系图谱数据架构设计

日期：2026-07-22
状态：已完成方案确认，等待规格复核

## 1. 背景与决策

当前项目已经实现公开作品目录、防剧透投影、Cytoscape 图谱、语义列表，以及一套单管理员 JSON 导入和多版本发布工作流。实际内容生产仍要求操作者理解完整 JSON，AI 管线尚未实现，管理端因此不能形成易用闭环。

本次调整采用干净切换：内容由仓库内 Codex Skill 联网研究并生成结构化快照，项目只负责可靠的数据 CRUD 和公开图谱绘制。删除全部 admin、Better Auth、人工审核、导入和发布功能。现有数据库数据不保留，使用新的数据库与迁移基线。

该调整可行。现有公开链路已经形成独立边界：

```text
PostgreSQL → WorkGraphDTO → projectGraph() → toCytoscapeElements() → Cytoscape / 语义列表
```

主要风险不是图形组件，而是 AI 快照能否稳定满足领域引用与渲染要求。新实现必须用真实浏览器闭环验证，并在失败时修改新 Schema、repository 或 Cytoscape 适配器；不恢复旧管理架构。

## 2. 范围

### 2.1 保留

- 公开作品目录与作品详情页面。
- 集数/章节进度、防剧透确认、阵营和关系类型筛选、人物聚焦。
- Cytoscape 客户端组件、领域投影、elements 适配器和样式。
- 人物与关系详情、语义列表替代视图、revision ETag 一致性。
- PostgreSQL、Drizzle、Zod、Vitest 和 Playwright 工程基础。

### 2.2 新增

- 仓库内 Codex Skill，用于作品识别、在线研究、来源整理和图谱生成。
- 确定性 `graph:data` CLI，用于校验、读取、创建、更新、版本读取和永久删除。
- Bearer API Key 保护的完整快照 CRUD API。
- 只保留最近 N 版的不可变 JSONB 快照模型。
- AI 风格固定 fixture 和 CLI 到浏览器的完整验收场景。

### 2.3 删除

- `/admin/**` 页面、组件、中间件、composable 和客户端 DTO。
- Better Auth、认证 API、管理员初始化脚本、管理员守卫和登录限流。
- import、revision、Diff、审核、发布、草稿和历史账本功能。
- 对应数据库表、测试、fixture、E2E、旧规格和旧实施计划。
- Better Auth 及代码审计确认没有运行时引用的依赖。

## 3. 目标架构

系统分为三个独立单元：

1. **Codex Skill**：负责非确定性的联网研究、来源判断和结构化内容生产。Skill 不读取数据库凭证，也不直接写数据库。
2. **CLI 与内容数据服务**：CLI 执行本地 Schema 校验、生成摘要并调用 API；服务端负责鉴权、领域校验、并发控制、事务写入和历史裁剪。
3. **公开图谱应用**：只读取当前快照，将领域 DTO 投影并转换为 Cytoscape elements。

AI 不生成 Cytoscape 专用 ID、classes 或 compound 节点。数据库也不保存 Cytoscape elements。唯一转换边界仍是 `toCytoscapeElements()`。

## 4. 快照数据契约

Skill 生成 `WorkSnapshotInput`：

```json
{
  "schemaVersion": 1,
  "work": {
    "slug": "three-body",
    "title": "三体",
    "unitType": "chapter",
    "totalUnits": 38
  },
  "factions": [],
  "characters": [],
  "relationships": [],
  "sources": [],
  "evidence": [],
  "layouts": {}
}
```

作品资料可以继续包含 `originalTitle`、`description`、`year` 和 `coverUrl`。阵营、人物、关系和来源使用稳定 key。关系端点、人物阵营、证据目标和证据来源必须指向同一快照内存在的实体；集数或章节字段不得超过 `totalUnits`。文本不得包含 HTML。

来源只保存 URL、标题、获取时间和最长 1,000 字符的必要摘录。证据使用 `targetKind + targetKey + sourceKey` 关联人物或关系。来源和证据不进入公开图谱主响应。

`layouts` 可选。Skill 初期不负责生成坐标；服务端把缺失布局规范化为 `{}`，客户端使用现有 CoSE 自动布局。未来可写入 `faction` 和 `free` 两组人物位置。

服务端字段不属于输入，包括作品 ID、snapshot ID、version、contentHash 和时间戳。`origin`、`reviewStatus`、revision 状态和基础版本字段被移除。

## 5. 数据模型

新数据库只保留两张内容表。

### 5.1 `works`

- `id`
- 当前公开目录字段：`slug`、`title`、`unitType`、`totalUnits`
- `currentSnapshotId`
- `createdAt`、`updatedAt`

`slug` 唯一。目录字段是当前快照的服务端投影，用于高效列出作品。

### 5.2 `work_snapshots`

- `id`
- `workId`
- 单作品内单调递增的 `version`
- `schemaVersion`
- 完整 `payload JSONB`
- 规范化内容的 `contentHash`
- `createdAt`

`workId + version` 唯一。服务层保证 `currentSnapshotId` 属于同一作品。每次有效更新插入新快照、更新作品目录字段和当前指针，再删除超出保留数量的最旧快照，全部位于同一事务。默认 `CONTENT_SNAPSHOT_RETENTION=10`。

`contentHash` 是规范化快照 JSON 的 SHA-256：对象键递归排序，数组顺序保留，因为实体顺序属于展示语义。内容哈希相同时返回当前版本，不制造空版本。回退通过读取旧版本并把它重新提交为新版本完成，版本号不会倒退。永久删除级联移除作品和全部快照。

## 6. 内容 API

受保护的内容 API 使用 `Authorization: Bearer <RELATIONSHIP_API_KEY>`：

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/api/content/works` | 列出可管理作品及当前版本 |
| `GET` | `/api/content/works/:id` | 读取当前完整快照和 ETag |
| `GET` | `/api/content/works/:id/versions` | 列出保留版本 |
| `GET` | `/api/content/works/:id/versions/:version` | 读取一个历史快照 |
| `POST` | `/api/content/works` | 创建作品和 V1 |
| `PUT` | `/api/content/works/:id` | 原子替换完整快照并生成下一版本 |
| `DELETE` | `/api/content/works/:id` | 永久删除作品和全部快照 |

更新和删除必须使用最近读取到的强 ETag，例如 `If-Match: "revision-<snapshot-id>"`。删除还必须发送与当前作品完全一致的 `X-Confirm-Work-Slug`，该条件由 API 而非仅由 CLI 校验。过期返回 `412`；slug 冲突返回 `409`；请求过大返回 `413`；Schema 或领域错误返回带字段路径的 `422`。数据库错误整体回滚。

若网络中断但写入实际成功，CLI 重新读取当前 `contentHash`。哈希相同即视为成功，不重复创建版本。

公开 `/api/works/**` 接口保持匿名访问。公开 repository 读取 JSONB 后先校验 `WorkSnapshotInput`，再补充服务器拥有的作品、snapshot 和版本字段并构造 `WorkGraphDTO`。

## 7. Codex Skill 与 CLI

Skill 位于仓库的 `.agents/skills/work-graph-data/`，执行以下流程：

1. 确认作品名称、媒介、年份或改编版本，避免同名作品混淆。
2. 联网研究并记录来源元数据和必要摘录。
3. 生成人物、阵营、关系、时间边界和证据关联。
4. 更新时先读取当前快照，复用稳定 key 后合并。
5. 使用 CLI 校验完整快照并生成实体数量与变更摘要。
6. 按目标环境的确认规则调用内容 API。
7. 重新读取公开 API，确认响应可通过 `WorkGraphDTO` 校验。

CLI 提供：

```bash
pnpm graph:data validate --file snapshot.json
pnpm graph:data list
pnpm graph:data get --slug three-body
pnpm graph:data create --file snapshot.json
pnpm graph:data update --slug three-body --file snapshot.json
pnpm graph:data delete --slug three-body --confirm three-body
pnpm graph:data versions --slug three-body
```

运行环境通过以下变量选择：

```env
RELATIONSHIP_API_BASE_URL=http://localhost:3000
RELATIONSHIP_API_KEY=replace-with-a-high-entropy-secret
```

CLI 只把 `localhost`、`127.0.0.1` 和 `::1` 判断为本地，其他 API 主机一律按线上环境处理。本地创建和更新可自动执行。线上创建和更新必须先展示目标环境、作品和变更摘要，并获得用户确认。永久删除在任何环境都必须再次确认，同时要求 CLI 的 slug 确认参数；CLI 将该值发送为 `X-Confirm-Work-Slug`。

中间快照存放在系统临时目录，不提交仓库。成功后清理；失败时输出路径用于诊断。密钥不写入快照、日志或命令输出。

## 8. 安全与错误处理

- 缺少服务端 `RELATIONSHIP_API_KEY` 时禁用内容 API，公开读取不受影响。
- Bearer key 使用恒定时间比较。
- 内容 API 不提供浏览器跨域访问，不向公开客户端暴露密钥。
- 请求体限制为 1 MiB，同时限制 JSON 深度和各类实体数量。
- URL 只允许 HTTP(S)，禁止嵌入用户名和密码；API 保存来源但不抓取网页。
- 日志仅记录请求 ID、动作、作品 ID、版本、耗时和结果。
- 不保留登录限流表；单密钥、低频 CLI 场景暂不增加限流基础设施。
- 删除必须同时满足有效 Bearer key、当前 ETag 和 CLI slug 二次确认。

## 9. 数据库与代码清理

现有开发库和测试库允许清空。实施前必须解析并打印确切数据库主机和库名，只允许自动重建回环地址上的明确开发库与测试库；任何非回环数据库都拒绝自动清理。`.env` 不提交也不重写。

删除旧 Drizzle 迁移并生成新基线。删除 admin/auth/import/revision 专用代码、测试和文档。对 `package.json` 做引用审计，仅保留运行时或开发流程实际使用的依赖。README、开发状态、环境变量示例和命令表必须改为 Skill 驱动流程。

此次调整不保留旧链路兼容层，也不以旧链路作为渲染失败时的回退。

## 10. 验证策略

日常开发优先增量验证：ESLint 指定修改文件；Vitest 指定测试或 related 模式；Nuxt 类型检查在每个功能切片结束时运行。全量 lint、typecheck、test、build 和 E2E 只在最终验收前运行。

### 10.1 单元测试

- 快照 Schema、稳定 key、引用、时间范围、内容哈希。
- 快照到 `WorkGraphDTO` 的转换。
- 投影和 Cytoscape elements 的节点、边、阵营映射。
- CLI 环境识别、摘要、线上确认和删除保护。

### 10.2 PostgreSQL 集成测试

- 创建 V1、更新 V2、相同内容不生成版本。
- ETag 与 slug 冲突、事务回滚和结构化错误。
- 只保留最近 N 版，当前版本不会被清理。
- 永久删除级联清理。
- API Key 缺失或错误时拒绝内容 API。

### 10.3 浏览器闭环

使用接近 AI 输出的固定快照执行：

```text
CLI 创建
→ 公开目录出现作品
→ 打开 Cytoscape
→ 校验人物节点、关系边和阵营
→ 验证进度过滤、聚焦、详情和语义列表
→ CLI 更新并读取新 ETag
→ CLI 永久删除
→ 公开页面返回 404
```

测试必须检查真实 Cytoscape 实例中的节点和边，而不只检查容器。无布局数据必须完成 CoSE 绘制。如果闭环失败，修改新数据契约、repository 或适配器直至通过。

### 10.4 最终验收

- 仓库不存在 admin/auth/import/revision/publish 运行时代码及对应依赖。
- 新迁移可在空开发库和测试库独立执行。
- 公开图谱既有功能、性能参考和无障碍列表继续通过。
- 全量质量门通过。
- 最后实际调用 Skill 获取一部作品、写入数据并在公开页面正确绘图。

## 11. 实施顺序

1. 直接删除 admin/auth/import/revision 代码、测试、依赖、旧迁移和过期文档，不建立兼容层。
2. 建立新快照 Schema、两表数据库基线和测试 fixture。
3. 实现内容 repository、事务写入、版本裁剪和公开 DTO 转换。
4. 实现 Bearer key API 和确定性 CLI。
5. 打通 CLI 到真实 Cytoscape 的浏览器闭环，并在新链路内修正契约或适配器。
6. 创建仓库内 Codex Skill，更新 README 与开发状态，并用真实作品完成最终验收。
