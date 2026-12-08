# Mock Server 服务端测试用例

本文档根据 `src-server/internal/server/server_test.go` 整理，描述当前自动化测试覆盖的功能、测试数据、操作步骤和预期结果。

## 1. 测试范围

| 用例编号 | 测试主题 | 对应自动化测试 |
| --- | --- | --- |
| TC-001 | 健康检查、静态资源和前端路由回退 | `TestHealthAndFallbackRoutes` |
| TC-002 | 服务、接口、Mock 用例和场景的完整配置链路 | `TestManagementLifecycleAndScenarioActivation` |
| TC-003 | 管理接口参数校验和接口筛选 | `TestManagementValidationAndFiltering` |
| TC-004 | 未命中 Mock 时转发到上游并保留查询参数 | `TestProxyForwardsUnmatchedRequestsAndPreservesQuery` |
| TC-005 | HTML 请求判断和 Mock 响应头序列化 | `TestUtilityFunctions` |

## 2. 测试环境与通用约定

### 2.1 环境要求

- Go 服务端模块位于 `src-server`。
- 自动化测试使用 MySQL，并要求测试数据库账号具备创建和删除数据库的权限。
- 测试优先读取 `MOCK_SERVER_TEST_DB_DSN`，其次读取 `MOCK_SERVER_DB_DSN`；未配置 DSN 时使用本地 MySQL 默认连接：
  `root:${MOCK_SERVER_DB_PASSWORD}@tcp(127.0.0.1:3306)/mock_server?charset=utf8mb4&parseTime=True&loc=Local`。
- 测试启动时创建带时间戳和随机后缀的临时数据库，结束后删除该数据库。
- 每条需要数据库的测试开始前会清空 `ScenarioBinding`、`Case`、`Route`、`Scenario` 和 `Service` 表，保证测试隔离。

### 2.2 通用断言

- 管理接口使用 JSON 请求体，并检查 HTTP 状态码和响应 JSON。
- 创建资源通常预期返回 `201 Created`，成功查询或更新预期返回 `200 OK`，删除预期返回 `204 No Content`。
- 所有路径、请求方法和响应内容均以实际测试代码为准；动态生成的资源 ID 只校验非空或用于后续关联。

## 3. 详细测试用例

### TC-001 健康检查、静态资源和前端路由回退

**目的**：验证健康检查、静态文件访问、HTML 前端路由回退和未知管理 API 的基础行为。

**前置条件**：

1. 创建临时客户端目录。
2. 在目录中写入 `index.html`，内容为 `index page`。
3. 在目录中写入 `app.js`，内容为 `console.log('ok')`。
4. 使用该目录注册测试路由。

**步骤与预期结果**：

| 步骤 | 请求 | 预期结果 |
| --- | --- | --- |
| 1 | `GET /api/health` | 返回 `200`，响应体为 `{"status":"ok"}`。 |
| 2 | `GET /app.js` | 返回 `200`，响应体为 `console.log('ok')`。 |
| 3 | 携带 `Accept: text/html,application/xhtml+xml` 请求 `GET /dashboard` | 返回 `200`，响应体为 `index page`，使用 `index.html` 作为前端路由回退页面。 |
| 4 | `GET /api/unknown` | 返回 `404`，响应体为 `{"error":"not found"}`。 |

### TC-002 服务、接口、Mock 用例和场景的完整配置链路

**目的**：验证从创建服务到激活场景，再到业务请求命中 Mock 响应的完整流程。

**前置条件**：

- 清空测试数据。
- 注册管理接口和请求回退路由。

**步骤与预期结果**：

| 步骤 | 请求或操作 | 预期结果 |
| --- | --- | --- |
| 1 | `POST /api/services`，请求体：`{"name":"User service","code":"user","baseUrl":"http://127.0.0.1:1"}` | 返回 `201`；服务 ID 非空；服务代码为 `user`。 |
| 2 | `POST /api/routes`，关联服务，方法 `get`，路径 `/api/users`，`enabled=true` | 返回 `201`；方法被规范化为 `GET`；接口 ID 非空。 |
| 3 | `POST /api/cases`，状态码 `201`，响应头 `X-Mock: true`，响应体 `{"users":[]}` | 返回 `201`；用例 ID 非空；响应头正确保存。 |
| 4 | `POST /api/scenarios`，名称 `Default scenario`，说明 `baseline` | 返回 `201`；场景创建成功。 |
| 5 | `PUT /api/scenarios/{scenarioId}/bindings`，绑定接口和 Mock 用例 | 返回 `200`；场景绑定替换成功。 |
| 6 | `POST /api/scenarios/{scenarioId}/activate` | 返回 `200`；接口被启用，且 `activeCaseId` 等于目标用例 ID。 |
| 7 | `GET /user/api/users` | 返回 Mock 配置的 `201`；响应体为 `{"users":[]}`；响应头 `X-Mock` 为 `true`。 |

### TC-003 管理接口参数校验和接口筛选

**目的**：验证服务代码校验、接口列表多条件筛选和重复接口拦截。

**前置条件**：

- 清空测试数据。
- 创建服务 `service-user`，代码为 `user`。
- 创建两个接口：
  - `route-get`：`GET /users`，启用；
  - `route-post`：`POST /users`，禁用。

**步骤与预期结果**：

| 步骤 | 请求或操作 | 预期结果 |
| --- | --- | --- |
| 1 | `POST /api/services`，服务代码填写 `bad code` | 返回 `400`；错误信息包含 `code may contain`。 |
| 2 | `GET /api/routes?serviceId=service-user&method=get&enabled=true&q=List` | 返回 `200`；结果只有 `route-get`，同时满足服务、方法、启用状态和名称关键字条件。 |
| 3 | 再次创建同一服务下的 `GET /users` 接口 | 返回 `400`；错误信息包含 `route already exists`。 |

### TC-004 未命中 Mock 时转发到上游并保留查询参数

**目的**：验证没有命中 Mock 配置时，请求会转发到服务上游，并正确拼接路径和保留查询参数及响应头。

**前置条件**：

1. 启动临时 HTTP 上游服务。
2. 上游服务预期收到路径 `/v1/users` 和查询参数 `page=2`。
3. 上游返回状态码 `202`、响应头 `X-Upstream: true` 和响应体 `upstream response`。
4. 创建服务 `user`，上游地址为临时服务地址加 `/v1`。

**步骤与预期结果**：

| 步骤 | 请求或操作 | 预期结果 |
| --- | --- | --- |
| 1 | `GET /user/users?page=2` | 上游收到 `/v1/users?page=2`。 |
| 2 | 检查 Mock Server 响应 | 返回 `202`；响应体为 `upstream response`；响应头 `X-Upstream` 为 `true`。 |

### TC-005 HTML 请求判断和 Mock 响应头序列化

**目的**：验证内部工具函数的边界行为和响应头 JSON 持久化转换。

**步骤与预期结果**：

| 步骤 | 输入或操作 | 预期结果 |
| --- | --- | --- |
| 1 | `acceptsHTML("application/json, text/html; q=0.8")` | 返回 `true`，能够识别带质量参数的 `text/html`。 |
| 2 | `acceptsHTML("application/json")` | 返回 `false`，非 HTML 类型不接受前端路由回退。 |
| 3 | 创建响应头 `{"X-Test":"ok"}` 并执行 `prepareCase` | 无错误；响应头被序列化到持久化字段。 |
| 4 | 清空内存中的响应头并执行 `hydrateCase` | 响应头恢复为 `{"X-Test":"ok"}`。 |

## 4. 当前覆盖边界

当前自动化测试已覆盖核心请求链路和主要校验，但以下场景尚未在 `server_test.go` 中形成独立断言：

- 服务、接口、用例和场景的更新、删除及不存在资源处理。
- 用例、场景绑定的查询和删除级联效果。
- Mock 路径带查询参数时的精确匹配。
- 无效上游 URL、上游连接失败和数据库查询失败时的 `502` 响应。
- POST、PUT、PATCH、DELETE 等非 GET 请求的代理和 Mock 命中。

以上项目属于后续可扩展测试范围，不改变本文件对现有测试逻辑的整理结果。

## 5. 执行方式

在仓库根目录执行：

```sh
cd src-server
go test ./...
```

生成或修改文档后，按仓库约定执行：

```sh
npm run format:changed
npm run check:changed
```
