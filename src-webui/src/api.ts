import type {
	IEntityCase,
	IEntityRoute,
	IEntityScenario,
	IEntityService,
	IScenarioBinding,
} from "./types";

export class ApiError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.name = "ApiError";
		this.status = status;
	}
}

async function request<T>(
	method: string,
	path: string,
	body?: unknown,
): Promise<T> {
	const response = await fetch(`/api${path}`, {
		method,
		headers:
			body === undefined ? undefined : { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	if (!response.ok) {
		throw new ApiError(response.status, localize(await errorText(response)));
	}
	if (response.status === 204) return undefined as T;
	return (await response.json()) as T;
}

/** Reads the API's { error } envelope; a proxy or gateway error has no envelope. */
async function errorText(response: Response): Promise<string> {
	try {
		const payload = await response.json();
		if (payload && typeof payload.error === "string" && payload.error) {
			return payload.error;
		}
	} catch {
		// Not JSON: the request never reached the API, such as a dev proxy
		// timeout while the Go server is down.
		if (response.status >= 500) {
			return "无法连接到 Mock Server 后端，请确认服务已启动";
		}
	}
	return `${response.status} ${response.statusText}`;
}

function localize(text: string) {
	return apiMessageCatalog[text] ?? text;
}

const apiMessageCatalog: Record<string, string> = {
	"name, code and baseUrl are required":
		"服务名称、服务代码和 Base URL 均为必填",
	"code may contain only letters, numbers, hyphens and underscores":
		"服务代码只能包含字母、数字、连字符和下划线",
	"baseUrl must be an absolute URL":
		"Base URL 必须是完整的 URL（如 https://user.example.com）",
	"service code already exists": "服务代码已存在",
	"serviceId, name and path are required and path must start with /":
		"所属服务、接口名称和接口路径均为必填，且路径需以 / 开头",
	"method is required": "请求方法为必填项",
	"service not found": "所属服务不存在",
	"route already exists": "同一服务下已存在相同方法和路径的接口",
	"activeCaseId must be bound to the route first": "请先将用例绑定到该接口",
	"activeCaseId is not bound to the route":
		"启用用例必须是已绑定到该接口的用例",
	"name is required": "名称为必填项",
	"responseStatus must be between 100 and 599":
		"响应状态码需在 100 到 599 之间",
	"case not found": "用例不存在",
	"a scenario can bind each route only once":
		"同一场景中每个接口只能关联一个用例",
	"route not found": "接口不存在",
	"case is not bound to route": "该用例未绑定到此接口",
	"not found": "数据不存在或已被删除",
};

export const api = {
	listServices: () => request<IEntityService[]>("GET", "/services"),
	createService: (item: Omit<IEntityService, "id">) =>
		request<IEntityService>("POST", "/services", item),
	updateService: (item: IEntityService) =>
		request<IEntityService>("PUT", `/services/${item.id}`, item),
	deleteService: (id: string) => request<void>("DELETE", `/services/${id}`),

	listRoutes: () => request<IEntityRoute[]>("GET", "/routes"),
	createRoute: (item: RouteInput) =>
		request<IEntityRoute>("POST", "/routes", item),
	updateRoute: (id: string, item: RouteInput) =>
		request<IEntityRoute>("PUT", `/routes/${id}`, item),
	deleteRoute: (id: string) => request<void>("DELETE", `/routes/${id}`),
	listRouteCases: (id: string) =>
		request<IEntityCase[]>("GET", `/routes/${id}/cases`),
	replaceRouteCases: (id: string, caseIds: string[]) =>
		request<IEntityCase[]>("PUT", `/routes/${id}/cases`, caseIds),

	listCases: () => request<IEntityCase[]>("GET", "/cases"),
	createCase: (item: CaseInput) => request<IEntityCase>("POST", "/cases", item),
	updateCase: (id: string, item: CaseInput) =>
		request<IEntityCase>("PUT", `/cases/${id}`, item),
	deleteCase: (id: string) => request<void>("DELETE", `/cases/${id}`),

	listScenarios: () => request<IEntityScenario[]>("GET", "/scenarios"),
	createScenario: (item: Omit<IEntityScenario, "id">) =>
		request<IEntityScenario>("POST", "/scenarios", item),
	updateScenario: (item: IEntityScenario) =>
		request<IEntityScenario>("PUT", `/scenarios/${item.id}`, item),
	deleteScenario: (id: string) => request<void>("DELETE", `/scenarios/${id}`),
	listBindings: (id: string) =>
		request<IScenarioBinding[]>("GET", `/scenarios/${id}/bindings`),
	replaceBindings: (
		id: string,
		items: Omit<IScenarioBinding, "scenarioId">[],
	) => request<IScenarioBinding[]>("PUT", `/scenarios/${id}/bindings`, items),
	activateScenario: (id: string) =>
		request<{ scenarioId: string; bindings: IScenarioBinding[] }>(
			"POST",
			`/scenarios/${id}/activate`,
		),
};

export type RouteInput = {
	serviceId: string;
	name: string;
	method: string;
	path: string;
	enabled: boolean;
	activeCaseId?: string;
};

export type CaseInput = {
	name: string;
	responseStatus: number;
	responseHeaders: Record<string, string>;
	responseBody: string;
};
