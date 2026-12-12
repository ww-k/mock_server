import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, api } from "./api";

import type {
	IBoundCase,
	IEntityCase,
	IEntityRoute,
	IEntityScenario,
	IEntityService,
	IScenarioBinding,
} from "./types";

export type MockData = {
	services: IEntityService[];
	routes: IEntityRoute[];
	cases: IBoundCase[];
	scenarios: IEntityScenario[];
	bindings: IScenarioBinding[];
};

/** Runs one write and reloads the data afterwards, rejecting when either fails. */
export type Run = <T>(action: () => Promise<T>) => Promise<T>;

const empty: MockData = {
	services: [],
	routes: [],
	cases: [],
	scenarios: [],
	bindings: [],
};

/** Turns a rejected request into a sentence a user can act on. */
export function errorMessage(error: unknown): string {
	if (error instanceof ApiError) return error.message;
	if (error instanceof TypeError) {
		return "无法连接到 Mock Server，请确认服务已启动";
	}
	return error instanceof Error ? error.message : "操作失败，请重试";
}

/** Adds each case's bound route ids, which the API only exposes per route. */
function withRouteIds(
	cases: IEntityCase[],
	routes: IEntityRoute[],
	routeCaseLists: IEntityCase[][],
): IBoundCase[] {
	const routeIdsByCase = new Map<string, string[]>();
	for (const [index, boundCases] of routeCaseLists.entries()) {
		for (const item of boundCases) {
			const list = routeIdsByCase.get(item.id);
			if (list) list.push(routes[index].id);
			else routeIdsByCase.set(item.id, [routes[index].id]);
		}
	}
	return cases.map((item) => ({
		...item,
		routeIds: routeIdsByCase.get(item.id) ?? [],
	}));
}

async function loadAll(): Promise<MockData> {
	const [services, routes, cases, scenarios] = await Promise.all([
		api.listServices(),
		api.listRoutes(),
		api.listCases(),
		api.listScenarios(),
	]);
	const [routeCaseLists, bindingLists] = await Promise.all([
		Promise.all(routes.map((route) => api.listRouteCases(route.id))),
		Promise.all(scenarios.map((scenario) => api.listBindings(scenario.id))),
	]);
	return {
		services,
		routes,
		cases: withRouteIds(cases, routes, routeCaseLists),
		scenarios,
		bindings: bindingLists.flat(),
	};
}

export function useMockData() {
	const [data, setData] = useState<MockData>(empty);
	const [status, setStatus] = useState<"loading" | "ready" | "error">(
		"loading",
	);
	const [loadError, setLoadError] = useState<unknown>(null);
	const [saving, setSaving] = useState(false);
	// Counts writes in flight; the reload of the last one to finish wins, so a
	// slow earlier request can never overwrite a newer result.
	const pendingWrites = useRef(0);
	const hasData = useRef(false);

	// A retry keeps the error on screen until the reload succeeds, instead of
	// flashing an empty table; only the first load shows the loading state.
	const refresh = useCallback(async () => {
		if (!hasData.current) setStatus("loading");
		try {
			const next = await loadAll();
			hasData.current = true;
			setData(next);
			setStatus("ready");
		} catch (error) {
			setLoadError(error);
			setStatus("error");
		}
	}, []);

	const run = useCallback(async <T>(action: () => Promise<T>) => {
		pendingWrites.current += 1;
		const timer = setTimeout(() => setSaving(true), 150);
		try {
			const result = await action();
			const next = await loadAll();
			if (pendingWrites.current === 1) {
				setData(next);
				setStatus("ready");
			}
			return result;
		} finally {
			clearTimeout(timer);
			pendingWrites.current -= 1;
			if (pendingWrites.current === 0) setSaving(false);
		}
	}, []);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	return { data, status, loadError, saving, refresh, run };
}
