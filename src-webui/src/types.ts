export type IEntityService = {
	id: string;
	name: string;
	code: string;
	baseUrl: string;
};

export type IEntityRoute = {
	id: string;
	serviceId: string;
	name: string;
	method: string;
	path: string;
	enabled: boolean;
	activeCaseId?: string;
};

export type IEntityCase = {
	id: string;
	name: string;
	responseStatus: number;
	responseHeaders: Record<string, string>;
	responseBody: string;
};

/** A case together with the routes it is bound to. */
export type IBoundCase = IEntityCase & { routeIds: string[] };

export type IEntityScenario = {
	id: string;
	name: string;
	description: string;
};

export type IScenarioBinding = {
	scenarioId: string;
	routeId: string;
	caseId: string;
};
