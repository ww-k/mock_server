# 内存路由表测试用例说明

本文说明 `src-server/internal/server/routetable_test.go` 中的测试用例：每个用例覆盖的行为、输入数据、预期结果，以及它保护的约束。

## 1. 被测对象

| 概念       | 类型                               | 文件            | 说明                                                 |
| ---------- | ---------------------------------- | --------------- | ---------------------------------------------------- |
| 路由表快照 | `routeTable`                       | `routetable.go` | 不可变，包含 `mocks` 和 `services` 两个 map          |
| 路由 key   | `routeKey{method, code, path}`     | `routetable.go` | 请求方法 + 服务 code + 接口路径                      |
| Mock 记录  | `routeRecord`                      | `routetable.go` | 一条启用路由的预计算响应，含 `rawQuery` 过滤条件     |
| 预计算响应 | `mockEntry{status, headers, body}` | `routetable.go` | 命中后直接写出，不再做任何解析                       |
| 快照持有者 | `routeIndex`                       | `routetable.go` | `Load` 无锁读，`update` 在互斥锁下发布新快照         |
| 请求入口   | `proxyRequest`                     | `proxy.go`      | 先查快照，未命中则转发到上游                         |
| 路径拆分   | `splitServicePath`                 | `proxy.go`      | `/user/api/list` 拆为 code `user` 与路径 `/api/list` |

测试分三类：

- 纯函数：`splitServicePath`
- 快照操作：`find`、`removeRoute`、`removeService`、`update`
- 端到端：`proxyRequest` 走真实的 `httptest` HTTP 链路

测试只构造内存快照，不依赖数据库。涉及数据库的刷新逻辑在 `store_test.go` 中覆盖。

## 2. 关键约束

下面几条约束决定了用例的设计，阅读断言时需要了解：

1. **key 的三个字段必须完全匹配**。method 区分大小写，比较前统一转大写；code 统一转小写。
2. **query 匹配规则**：记录的 `rawQuery` 为空视为通配，匹配任意请求；非空时必须与请求的 `RawQuery` 字符串完全相等，不解析参数顺序。
3. **同一 key 可以有多条记录**（同 method、code、path 下配置了不同 query 的路由），`find` 返回 bucket 中第一条满足 query 条件的记录。
4. **快照不可变**：`update` 发布新快照后，旧快照的 map 结构不能被改动。`update` 对 bucket 做了拷贝，但 `routeRecord` 指针是共享的，所以约束范围是"结构不变"，不含记录内部字段。
5. **只有路径首段是已知 service code 时才进入代理逻辑**，否则交给静态文件回退。

## 3. 测试用例

### 3.1 TestSplitServicePath

保护的行为：请求路径按首段拆出 service code，首段之后的内容（含前导 `/`）原样作为上游路径。

| 输入路径          | code   | remainder    | ok    | 说明                            |
| ----------------- | ------ | ------------ | ----- | ------------------------------- |
| `/user/api/list`  | `user` | `/api/list`  | true  | 常规情况                        |
| `/user/api/list/` | `user` | `/api/list/` | true  | 结尾斜杠保留                    |
| `/user/`          | `user` | `/`          | true  | remainder 为根路径              |
| `/user`           | -      | -            | false | 只有 code，没有接口路径，不代理 |
| `/`               | -      | -            | false | 空路径                          |
| ``（空串）        | -      | -            | false | 空路径                          |

后三种情况返回 `false`，`proxyRequest` 据此返回 `false`，由静态文件回退处理。

### 3.2 TestFindMatchesMethodCodePathAndQuery

保护的行为：`find` 的匹配优先级和 key 字段的隔离性。

构造的 bucket（key 均为 `GET /user /api/list`）：

| routeID   | rawQuery | body    |
| --------- | -------- | ------- |
| `r-query` | `page=1` | `query` |
| `r-any`   | （空）   | `any`   |

| 请求                                  | 预期      | 原因                                       |
| ------------------------------------- | --------- | ------------------------------------------ |
| `GET user /api/list`，query `page=1`  | `r-query` | 第一条记录 query 相等，优先命中            |
| `GET user /api/list`，query `other=1` | `r-any`   | 第一条不匹配，第二条 `rawQuery` 为空，通配 |
| `PUT user /api/list`                  | nil       | method 不同，key 不匹配                    |
| `GET billing /api/list`               | nil       | code 不同，key 不匹配                      |

注意第一条记录排在 bucket 前面，所以 query 精确匹配优先于通配记录。这依赖记录在 bucket 中的顺序，当前构建逻辑按路由加载顺序追加。

### 3.3 TestRemoveRouteAndService

保护的行为：删除操作只移除目标记录，不影响其他记录，并清理变空的 bucket。

初始快照：

| key           | 记录（routeID / serviceID） |
| ------------- | --------------------------- |
| `GET user /a` | `r1/s1`，`r2/s2`            |
| `GET user /b` | `r1/s1`                     |

services：`user -> s1`，`billing -> s2`。

第一步，`removeRoute("r1")`：

| 断言                    | 预期            |
| ----------------------- | --------------- |
| `GET user /a` 的 bucket | 只剩 `r2`       |
| `GET user /b` 的 bucket | 整个 key 被删除 |

第二步，`removeService("s2")`：

| 断言                    | 预期                            |
| ----------------------- | ------------------------------- |
| `GET user /a`           | 被删除（剩下的 `r2` 属于 `s2`） |
| services 中的 `billing` | 被删除                          |
| services 中的 `user`    | 保留，不受影响                  |

### 3.4 TestUpdatePublishesNewSnapshotWithoutMutatingCurrent

保护的行为：copy-on-write。`update` 发布新快照后，之前 `Load` 到的快照保持原样。

操作：初始快照只有 `GET user /a` 下一条 `r1` 和 `user -> s1`。在 `update` 回调中向同一 key 追加 `r2`，并新增 `billing -> s2`。

| 快照                     | `GET user /a` 长度 | 是否含 `billing` |
| ------------------------ | ------------------ | ---------------- |
| 更新前持有的 `before`    | 1                  | 否               |
| 更新后 `Load` 的 `after` | 2                  | 是               |

这条用例对应线上场景：请求处理中持有旧快照时，管理接口并发修改路由表，旧快照不能被改写。

### 3.5 TestConcurrentUpdateAndRead

保护的行为：写者加互斥锁、读者无锁，在并发下读者看到的每一份快照都是自洽的。

做法：

1. 先 `update` 一次，放入 `r0`，保证 bucket 非空。
2. 起一个 goroutine 连续 `update` 500 次，每次向同一 key 追加一条 `r-more`。
3. 主 goroutine 反复 `Load` 并调用 `find`，直到看到 bucket 长度达到 500（初始 1 条 `r0` 加上至少 499 条 `r-more`）。

断言：读者每次 `find` 都必须拿到 `r0`。如果 `update` 没有拷贝 bucket 而直接在旧切片上 `append`，读者会在某一轮观察到 bucket 被改写或首条记录错位，`find` 返回值会偏离 `r0`。

说明：本机没有 CGO，无法运行 `go test -race`，这条用例是对并发正确性的替代覆盖，配合 `-count` 多轮运行。

### 3.6 TestProxyRequestServesMockThenForwards

保护的行为：`proxyRequest` 的完整决策顺序，以及转发时路径和 Host 的处理。

环境：

- 一个 `httptest` 上游，响应头回显 `X-Upstream-Host: <收到的 Host>`，响应体为 `upstream:<path>?<query>`。
- 快照中只有一条 mock：`GET user /api/list`，返回 `200`、`Content-Type: application/json`、body `[]`。
- `user` 服务指向上游。
- `proxyRequest` 返回 `false` 时返回 `404 fallback`，模拟静态回退。
- 通过真实的 `httptest.NewServer` + `http.Client` 发请求，因为 Go 1.27 的 `ReverseProxy` 会调用 `CloseNotify`，`httptest.ResponseRecorder` 不支持。

| 请求                      | 状态码 | 响应体                    | 校验的响应头                     | 覆盖点                                              |
| ------------------------- | ------ | ------------------------- | -------------------------------- | --------------------------------------------------- |
| `GET /user/api/list`      | 200    | `[]`                      | `Content-Type: application/json` | 命中 mock，状态、头、体都来自预计算记录             |
| `POST /user/api/list`     | 200    | `upstream:/api/list?`     | -                                | method 不匹配，没有 mock，转发；code 前缀被剥掉     |
| `GET /user/api/other?x=1` | 200    | `upstream:/api/other?x=1` | `X-Upstream-Host` 等于上游 Host  | 路径未配置，转发；query 保留；Host 设为上游 Host    |
| `GET /unknown/api/list`   | 404    | `fallback`                | -                                | 首段不是已知 code，返回 `false` 走回退              |
| `GET /user`               | 404    | `fallback`                | -                                | 只有 code 没有路径，`splitServicePath` 返回 `false` |

第二、三行同时验证了转发路径的拼接：请求路径 `/user/api/list` 到上游变成 `/api/list`，service code 不会泄漏到上游。

## 4. 基准测试

两个基准用 200 条路由的快照，请求 `GET /user/api/list/42`（命中 mock）。

| 基准                             | 方式                                    | 用途                                        |
| -------------------------------- | --------------------------------------- | ------------------------------------------- |
| `BenchmarkProxyRequestMockHit`   | 真实 HTTP，`RunParallel`                | 观察完整链路，数值主要反映 TCP 和 HTTP 开销 |
| `BenchmarkProxyRequestInProcess` | 进程内 `ServeHTTP` + `ResponseRecorder` | 隔离出路由查找和响应写出的成本              |

运行方式：

```bash
cd src-server
go test ./internal/server -run xxx -bench BenchmarkProxyRequest -benchmem
```

`-run xxx` 用于跳过功能测试，只跑基准。

本机参考值（13th Gen Intel i5-13400，16 逻辑核）：进程内基准约 2.4 到 3.1 微秒每次，14 次内存分配。改造前同样 200 条路由、去掉数据库访问后的纯查找逻辑约 5.7 微秒、51 次分配；改造前每次请求还有 3 次数据库查询，这部分未计入。

## 5. 运行

```bash
cd src-server
go test ./internal/server
```

只跑某一个用例：

```bash
go test ./internal/server -run TestFindMatchesMethodCodePathAndQuery -v
```

## 6. 未覆盖范围

以下逻辑不在这个文件里，由 `store_test.go` 通过 `sqlmock` 驱动真实 GORM SQL 覆盖：

- 启动时 `build` 从三张表构建快照
- `refreshService` 更新 baseUrl，以及修改 code 后对路由重新 key
- `refreshRoute` / `refreshRoutes` 按 `activeCaseId` 重建记录
- `replaceRouteCases` 替换 Route 的绑定，不改动 `active_case_id`
- `updateRoute` 拒绝不存在的 `activeCaseId`（不要求已绑定）
- `replaceBindings` 拒绝不存在的 `caseId`（不要求已绑定）
- `reload` 在激活 scenario 后全量重建
- 管理接口各个 handler 落库后调用对应的刷新钩子
