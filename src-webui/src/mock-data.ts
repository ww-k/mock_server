export type IEntityService = {
	id: string;
	name: string;
	code: string;
	baseUrl: string;
};

export type IEntityRoute = {
	id: string;
	service: string;
	name: string;
	method: string;
	path: string;
	enabled: boolean;
	activeCaseId?: string;
};

export type IEntityCase = {
	id: string;
	routeId: string;
	routeIds?: string[];
	name: string;
	enabled: boolean;
	responseStatus: number;
	responseHeaders: string;
	responseBody: string;
};

export type IEntityScenario = {
	id: string;
	name: string;
	description: string;
};

export type ScenarioRouteCaseRelation = {
	scenarioId: string;
	routeId: string;
	caseId: string;
};

export const initialServices: IEntityService[] = [
	{
		id: "user",
		name: "用户系统",
		code: "USER",
		baseUrl: "https://user.example.com",
	},
	{
		id: "billing",
		name: "计费系统",
		code: "BILLING",
		baseUrl: "https://billing.example.com",
	},
];

const jsonHeaders = '{\n  "Content-Type": "application/json"\n}';

export const initialRoutes: IEntityRoute[] = [
	{
		id: "login",
		service: "user",
		name: "用户登录",
		method: "POST",
		path: "/api/login",
		enabled: true,
		activeCaseId: "login-default",
	},
	{
		id: "list",
		service: "user",
		name: "用户列表",
		method: "GET",
		path: "/api/list",
		enabled: true,
		activeCaseId: "list-default",
	},
	{
		id: "billing-query",
		service: "billing",
		name: "账单查询",
		method: "GET",
		path: "/api/billing/query",
		enabled: false,
		activeCaseId: "billing-default",
	},
];

export const initialCases: IEntityCase[] = [
	{
		id: "login-default",
		routeId: "login",
		name: "默认登录响应",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "token": "mock-token",\n  "expiresIn": 7200\n}',
	},
	{
		id: "login-error",
		routeId: "login",
		name: "登录失败响应",
		enabled: false,
		responseStatus: 401,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "message": "invalid credentials"\n}',
	},
	{
		id: "list-default",
		routeId: "list",
		name: "空列表响应",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "items": [],\n  "total": 0\n}',
	},
	{
		id: "list-seeded",
		routeId: "list",
		name: "带数据列表响应",
		enabled: false,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "items": [{ "id": 1 }],\n  "total": 1\n}',
	},
	{
		id: "billing-default",
		routeId: "billing-query",
		name: "空账单响应",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "items": [],\n  "total": 0\n}',
	},
];

export const initialScenarios: IEntityScenario[] = [
	{
		id: "scenario-1",
		name: "业务场景 1",
		description: "默认成功流程",
	},
	{
		id: "scenario-2",
		name: "业务场景 2",
		description: "异常与带数据流程",
	},
];

export const initialScenarioRouteCaseRelations: ScenarioRouteCaseRelation[] = [
	{ scenarioId: "scenario-1", routeId: "login", caseId: "login-default" },
	{ scenarioId: "scenario-1", routeId: "list", caseId: "list-default" },
	{
		scenarioId: "scenario-1",
		routeId: "billing-query",
		caseId: "billing-default",
	},
	{ scenarioId: "scenario-2", routeId: "login", caseId: "login-error" },
	{ scenarioId: "scenario-2", routeId: "list", caseId: "list-seeded" },
	{
		scenarioId: "scenario-2",
		routeId: "billing-query",
		caseId: "billing-default",
	},
];

export function emptyCase(routeId: string): IEntityCase {
	return {
		id: "new",
		routeId,
		routeIds: routeId ? [routeId] : [],
		name: "",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "message": "ok"\n}',
	};
}
