# Mock Server 产品说明

## 1. 产品定位

Mock Server 是一个面向开发和测试环境的可配置 HTTP 网关。业务服务只需要把依赖服务的 `BASE_URL` 指向 Mock Server，Mock Server 根据路径前缀识别目标服务：已配置且启用的接口返回 Mock 响应，未配置或已禁用的接口代理到上游服务。

## 2. 核心请求规则

依赖服务配置示例：

```yaml
USER:
  BASE_URL: https://mock.example.com/user
BILLING:
  BASE_URL: https://mock.example.com/billing
```

请求 `GET https://mock.example.com/user/api/list` 时，先通过 `/user` 找到上游地址，再使用请求方法和 `/api/list` 匹配 Mock 接口。命中且启用时返回配置的响应；没有匹配项或接口已禁用时转发到上游服务。

## 3. 功能范围

### 3.1 代理服务管理

维护服务名称、服务代码和上游 Base URL。服务代码作为 Mock Server 的路径前缀，要求唯一且只包含字母、数字、短横线或下划线。支持新增、修改和删除；删除前需要确认，并提示该服务下的 Mock 接口会失去归属。

### 3.2 Mock 接口管理

维护服务、接口名称、请求方法、接口路径、启用状态和响应内容。支持按服务、请求方法、启用状态及接口名称/路径关键字过滤。列表提供查看/编辑响应内容、修改基础配置和删除操作。

禁用的接口和没有 Mock 配置的接口统一走上游代理逻辑。

## 4. 数据模型

### ProxyService

| 字段      | 类型     | 说明         |
| --------- | -------- | ------------ |
| id        | string   | 唯一标识     |
| name      | string   | 服务名称     |
| code      | string   | URL 前缀     |
| baseUrl   | string   | 上游服务地址 |
| updatedAt | datetime | 最近更新时间 |

### MockRoute

| 字段            | 类型    | 说明                                |
| --------------- | ------- | ----------------------------------- |
| id              | string  | 唯一标识                            |
| serviceId       | string  | 所属代理服务                        |
| name            | string  | 接口名称                            |
| method          | enum    | GET、POST、PUT、PATCH、DELETE 等    |
| path            | string  | 以 `/` 开头的接口路径，可带查询参数 |
| enabled         | boolean | 是否参与 Mock 匹配                  |
| responseStatus  | number  | HTTP 响应状态码，如 200、404        |
| responseHeaders | object  | HTTP 响应头键值对                   |
| responseBody    | string  | HTTP 响应体，可为 JSON 或纯文本     |

## 5. 非功能要求

- 所有配置变更需要即时反馈，并在服务重启后保持。
- 路由匹配需要区分请求方法，避免同一路径不同方法互相覆盖。
- 上游转发需要保留必要的请求头、查询参数和请求体，并记录超时与错误。
- 管理界面需要展示 Mock/代理状态，便于排查测试请求为何没有命中 Mock。
- 删除和批量变更属于高风险操作，需要二次确认或可恢复机制。
