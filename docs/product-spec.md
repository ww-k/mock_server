# Mock Server 产品说明

## 1. 产品定位

Mock Server 是一个面向开发和测试环境的可配置 HTTP 网关。业务服务只需要把依赖服务的 `BASE_URL` 指向 Mock Server，Mock Server 根据路径前缀识别目标服务：已配置且启用的接口返回 Mock 响应，未配置或已禁用的接口代理到上游服务。

## 2. 用户故事及使用示例

例如，一个 AI 网关服务，依赖上有两个服务 用户系统、计费系统。
AI 网关服务中，通常会配置这两服务的baseUrl

```yaml
USER:
  BASE_URL: https://user.example.com
BILLING:
  BASE_URL: https://billing.example.com
```

然后调用接口时，会类似这样`GET ${USER.BASE_URL}/api/list`

依赖的服务多了后，特别是依赖的服务不属于我维护，测试新功能时就特别难。

为了解决这些问题，特意做这个mock server。

使用方法如下：

1，假设mock 了以下接口

| 请求方法 | 目标BaseUrl                 | 目标接口路径       | Mock BaseUrl                     |
| -------- | --------------------------- | ------------------ | -------------------------------- |
| POST     | https://user.example.com    | /api/list          | https://mock.example.com/user    |
| GET      | https://user.example.com    | /api/list          | https://mock.example.com/user    |
| GET      | https://billing.example.com | /api/billing/query | https://mock.example.com/billing |

2, 依赖的其他服务的base url设置为mock server

```yaml
USER:
  BASE_URL: https://mock.example.com/user
BILLING:
  BASE_URL: https://mock.example.com/billing
```

- mock server收到请求`GET https://mock.example.com/user/api/login`, mock表中没有这一项，则代理到 https://user.example.com/api/login
- mock server收到请求`GET https://mock.example.com/user/api/list`, 返回设置好的mock数据
- 有mock的接口走mock逻辑，没mock的接口代理到上游服务。

## 3. 功能范围

### 3.1 Mock 接口

核心概念，其他所有功能都是围绕它来做。

有mock的接口走mock逻辑，没mock的接口代理到上游服务。

### 3.2 Mock 用例

预先为 Mock接口 定义好多种响应方案，方便Mock 接口快速切换响应方案。包含：

- ResponseStatus,
- ResponseHeaders
- ResponseBody

### 3.3 代理服务

定义上游代理服务

- 方便 Mock 接口的 设置BasePath，不用每个接口都重复填写

### 3.4 业务场景

定义多个 Mock 接口的 响应方案 为业务场景，方便批量切换Mock 接口的相应方案
