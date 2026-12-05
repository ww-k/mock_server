export type Service = {
	id: string;
	name: string;
	code: string;
	baseUrl: string;
	routes: number;
};

export type Route = {
	id: string;
	service: string;
	name: string;
	method: string;
	path: string;
	enabled: boolean;
	responseStatus: number;
	responseHeaders: string;
	responseBody: string;
};

export const initialServices: Service[] = [
	{
		id: "user",
		name: "用户系统",
		code: "USER",
		baseUrl: "https://user.example.com",
		routes: 2,
	},
	{
		id: "billing",
		name: "计费系统",
		code: "BILLING",
		baseUrl: "https://billing.example.com",
		routes: 1,
	},
];

const jsonHeaders = '{\n  "Content-Type": "application/json"\n}';

export const initialRoutes: Route[] = [
	{
		id: "login",
		service: "user",
		name: "用户登录",
		method: "POST",
		path: "/api/login",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "token": "mock-token",\n  "expiresIn": 7200\n}',
	},
	{
		id: "list",
		service: "user",
		name: "用户列表",
		method: "GET",
		path: "/api/list",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "items": [],\n  "total": 0\n}',
	},
	{
		id: "billing-query",
		service: "billing",
		name: "账单查询",
		method: "GET",
		path: "/api/billing/query",
		enabled: false,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "items": [],\n  "total": 0\n}',
	},
];

export function emptyRoute(): Route {
	return {
		id: "new",
		service: "user",
		name: "",
		method: "GET",
		path: "",
		enabled: true,
		responseStatus: 200,
		responseHeaders: jsonHeaders,
		responseBody: '{\n  "message": "ok"\n}',
	};
}
