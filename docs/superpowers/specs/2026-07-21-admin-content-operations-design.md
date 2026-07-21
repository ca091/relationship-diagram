# 管理端内容运营闭环设计

日期：2026-07-21  
状态：已确认；工程与认证基础已完成，线性多版本闭环待实施
补充确认：2026-07-21，采用单一当前发布版本、最多一个活动草稿和纵向切片交付

## 1. 背景与目标

当前仓库已经完成公开只读链路，以及管理端工程与认证基础：双布局图谱契约、延迟加载、CI、单管理员会话、服务端授权、数据库登录限流和响应式登录页均已落地。Vitest、Playwright、类型检查、生产构建和迁移一致性基线均可通过。当前产品断点仍是内容无法在应用内创建、审核和发布。

本阶段目标是让单个管理员完成一部作品的 V1/V2 内容运营闭环：创建作品、通过 JSON 批量导入、使用表单修订、维护来源与双布局、检查 Diff、校验并原子发布。AI 内容生产不在本阶段实现；它必须复用本阶段的草稿和发布服务。

## 2. 核心原则

- 公开 API 只读取 `works.currentPublishedRevisionId` 指向的已发布快照。
- 已发布 revision 永不原地修改；后续更新从当前发布版本克隆 draft。
- 每部作品只允许一个当前发布 revision，最多允许一个处于 `draft` 或 `review` 的活动 revision；本阶段不支持分支草稿或多个版本同时公开。
- revision 版本号在作品内单调递增。V1/V2 只是首次发布与后续修订的验收示例，不是两个固定或并行公开的产品版本。
- 表单编辑和 JSON 导入使用相同的 Zod Schema、领域校验和 revision service。
- JSON 导入分为预览与提交，预览不写数据库，提交在单个事务中完成。
- 发布锁定作品并校验 `baseRevisionId`，禁止旧草稿覆盖较新版本。
- 人工关系没有来源时产生 warning，但不阻断发布；未来 AI 关系必须有来源且经过人工确认。
- AI 只能生成草稿或补丁，不能调用发布能力。

## 3. 目标架构

公开链路保持不变：

```text
Published Revision
  → Public Repository
  → WorkGraphDTO
  → projectGraph()
  → Cytoscape / 语义列表
```

新增管理链路：

```text
管理员
  → Admin API
  → Revision Service
  → Draft Snapshot
  → Import / Edit / Diff / Validate
  → Atomic Publish
```

HTTP handler 仅负责管理员鉴权、Zod 输入解析、服务调用和错误映射。克隆、不可变性、导入、Diff、校验和发布规则集中在领域服务，页面和 API 不复制业务规则。

## 4. 数据模型

在现有 `works`、`work_revisions`、`factions`、`characters`、`relationships` 和 `graph_layouts` 上扩展：

- `works` 增加可选简介、原名、年份和封面等目录元数据。
- 内容实体增加 `origin: manual | ai` 和 `reviewStatus: confirmed | needs_review | rejected`；人工创建默认 `manual + confirmed`。
- 新增 `sources`，保存 URL、标题、域名、检索时间和短摘录，不保存完整网页。
- 新增 `evidence_links`，按 revision、目标类型和 stable key 关联证据。
- Better Auth 所需表和 PostgreSQL 限流桶已在工程基础阶段实现。
- `work_revisions` 增加递增的 `contentVersion` 和 `updatedAt`；每次内容、证据或布局变更都递增版本，用于使旧校验结果失效。
- `work_revisions.version` 在作品内单调递增；`baseRevisionId` 指向创建草稿时的当前发布版本。首次发布草稿的 `baseRevisionId` 为空。
- 数据库约束保证每部作品最多一个 `draft/review` 活动 revision；历史 `published/archived` revision 可保留任意数量，但公开指针始终只指向一个版本。
- draft 克隆必须复制实体、来源、证据及两种布局，同时保留 stable key、生成新行 ID。

`WorkGraphDTO` 已升级为显式双布局，并将 `schemaVersion` 从 1 提升到 2：

```ts
layouts: {
  faction?: { positions: Record<string, Position> }
  free?: { positions: Record<string, Position> }
}
```

## 5. 管理 API

主要端点：

```text
POST /api/admin/works
GET  /api/admin/works
POST /api/admin/works/:id/revisions
GET  /api/admin/works/:id/revisions/:revisionId
POST /api/admin/works/:id/revisions/:revisionId/import/preview
POST /api/admin/works/:id/revisions/:revisionId/import/commit
POST /api/admin/works/:id/revisions/:revisionId/validate
GET  /api/admin/works/:id/revisions/:revisionId/diff
PUT  /api/admin/works/:id/revisions/:revisionId/layouts/:mode
POST /api/admin/works/:id/revisions/:revisionId/publish
```

阵营、人物、关系、来源和证据使用独立的资源 CRUD 端点。revision 状态只允许 `draft → review → published → archived`，也允许 `review → draft` 退回修改；已发布和已归档 revision 不可写。任何修改这两类 revision 的请求返回 `409`。

JSON 被视为目标快照，而不是无上下文 patch。预览以 stable key 对比当前 draft，明确列出 added、updated 和 removed；提交在管理员确认后原子替换 draft 的实体、来源、证据与布局集合。预览必须返回 `contentVersion`，提交时版本不一致则返回 `409`，防止覆盖预览后的表单修改。

## 6. 管理界面与流程

页面包括：

- `/admin/login`：账号密码登录；关闭注册，管理员由脚本初始化。
- `/admin/works`：作品、当前发布版本、草稿、校验状态和更新时间。
- `/admin/works/new`：创建空作品或通过 JSON 建立首个草稿。
- `/admin/works/[id]/revisions/[revisionId]`：作品信息、阵营、人物、关系、来源、布局、Diff 和发布检查工作台。

首次发布流程：创建作品 → 预览 JSON → 确认导入 draft → 表单修订 → 保存双布局 → 查看 Diff 与校验结果 → 发布 V1 → 公开页面验证。

后续更新从当前发布版本克隆 draft，按 stable key 显示 added、updated 和 removed。若 `baseRevisionId` 已过期，草稿进入冲突状态且禁止发布。

管理界面不要求管理员理解 revision 技术术语。作品列表和工作台统一使用“当前发布”“编辑中草稿”“历史版本”；只有 Diff、审计信息和 URL 中展示具体版本号。

发布必须在单个数据库事务中完成：锁定作品，重新校验 `contentVersion`、warning 确认和 `baseRevisionId`，将旧当前版本转为 `archived`，将目标草稿转为 `published`，最后更新 `currentPublishedRevisionId`。任一步失败都回滚，公开页面继续读取旧版本。

编辑器子组件只接收 typed model 并发出已校验 patch；页面统一管理保存状态、脏数据提醒和导航。校验响应包含 `contentVersion`，并为每条 issue 提供由 code、实体类型和 stable key 组成的稳定 ID；发布请求必须携带同一版本。发布按钮只有在最近一次校验没有 blocking issue、且校验后草稿未继续变化时才启用。每条 warning ID 都必须显式确认。

## 7. 校验、错误与安全

阻断项包括 Schema 错误、重复 stable key、悬空关系端点、时间范围越界、`faction` 或 `free` 任一布局缺少人物坐标、未审核 AI 内容、过期 `contentVersion` 和 base revision 冲突。人工关系缺少来源仅为 warning。

统一 HTTP 语义：`400` 请求错误，`401/403` 身份错误，`404` 资源不存在，`409` 版本或状态冲突，`422` 导入/发布校验失败，`429` 限流。

所有管理 API 服务端再次鉴权；页面中间件只改善导航体验。登录、导入、校验和发布分别限流。JSON 限制体积、实体数量、字符串长度和嵌套深度，不接受脚本或 HTML。内部 redirect 只允许 `/admin/`。日志不记录密码、会话或完整导入内容。

## 8. 测试与验收

- 单元测试：双布局契约、导入标准化、Diff、发布校验。
- 集成测试：draft 克隆、证据复制、已发布快照不可变、冲突与事务回滚。
- Nuxt 测试：认证、权限、管理 API、导入预览、编辑器和发布检查。
- E2E：登录、JSON 导入、人工修改、双布局保存、发布 V1、克隆并发布 V2、公开页面原子切换。

每个阶段运行 `pnpm typecheck`、`pnpm test`、相关 Playwright 测试和 `pnpm build`。

## 9. 迭代顺序

工程与认证基础已经完成。剩余功能按纵向切片交付，每个切片同时包含所需的数据模型、领域服务、管理 API、页面和测试：

1. **首次发布 V1：** 实现作品列表、创建作品、空 V1 草稿、JSON 预览/提交、基础表单修订、校验与原子发布；发布后从公开页面读取 V1。
2. **完整编辑能力：** 补齐阵营、人物、关系、来源证据、双布局编辑、稳定 key Diff、warning 确认和脏数据保护，使单个草稿可在一个工作台内完成审核。
3. **后续修订 V2：** 从当前发布版本完整克隆新草稿，验证旧版本不可变、base revision 冲突、V1→V2 原子切换和历史版本读取。
4. **真实运营验证：** 使用一部真实作品完成登录、创建、导入、人工修订、布局、发布 V1、克隆并发布 V2、公开浏览的全流程演练。
5. **AI 内容管线：** 仅在人工内容运营闭环稳定后启动，并复用同一草稿、校验、Diff 和发布服务。

## 10. 完成标准

- 未登录用户无法读取或修改任何管理资源。
- 导入失败不会留下部分数据。
- 管理员可独立完成 V1/V2 创建、审核和发布。
- 每部作品只有一个当前公开版本和最多一个活动草稿；历史版本按线性版本号保留，不支持分支或并行公开。
- 已发布快照不可变，冲突不会破坏当前公开版本。
- 两种布局都能保存并由公开页面正确恢复。
- 人工无来源关系可在明确 warning 后发布；AI 内容规则已由数据模型预留。
- 一部真实作品完成从录入到公开浏览的验证，全部测试与构建通过。

完整浏览器验收路径为：登录 → 创建作品 → 导入并编辑 V1 → 校验和确认 warnings → 发布 V1 → 从 V1 克隆 V2 草稿 → 修改并查看 Diff → 发布 V2 → 查看历史 V1 → 验证公开页面只展示 V2。
