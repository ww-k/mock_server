import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@ui-sdk/core/web.css";

import { AppShell, type Page } from "./components/app-shell";
import { CaseManagement } from "./components/case-management";
import { RouteManagement } from "./components/route-management";
import { ScenarioManagement } from "./components/scenario-management";
import { ServiceManagement } from "./components/service-management";
import {
	type IEntityCase,
	type IEntityRoute,
	type IEntityScenario,
	type IEntityService,
	initialCases,
	initialRoutes,
	initialScenarioRouteCaseRelations,
	initialScenarios,
	initialServices,
	type ScenarioRouteCaseRelation,
} from "./mock-data";
import "./styles.css";

function App() {
	const [page, setPage] = useState<Page>("routes");
	const [services, setServices] = useState<IEntityService[]>(initialServices);
	const [routes, setRoutes] = useState<IEntityRoute[]>(initialRoutes);
	const [cases, setCases] = useState<IEntityCase[]>(initialCases);
	const [scenarios, setScenarios] =
		useState<IEntityScenario[]>(initialScenarios);
	const [scenarioRelations, setScenarioRelations] = useState<
		ScenarioRouteCaseRelation[]
	>(initialScenarioRouteCaseRelations);
	const activateScenario = (scenario: IEntityScenario) => {
		const caseByRoute = new Map(
			scenarioRelations
				.filter((relation) => relation.scenarioId === scenario.id)
				.map((relation) => [relation.routeId, relation.caseId]),
		);
		setCases((items) =>
			items.map((item) => ({
				...item,
				enabled: (item.routeIds ?? [item.routeId]).some(
					(routeId) => caseByRoute.get(routeId) === item.id,
				),
			})),
		);
		setRoutes((items) =>
			items.map((route) => ({
				...route,
				activeCaseId: caseByRoute.get(route.id) ?? route.activeCaseId,
			})),
		);
	};
	return (
		<AppShell page={page} onPageChange={setPage}>
			{page === "routes" ? (
				<RouteManagement
					services={services}
					routes={routes}
					onRoutesChange={setRoutes}
					cases={cases}
					onCasesChange={setCases}
				/>
			) : page === "cases" ? (
				<CaseManagement
					cases={cases}
					routes={routes}
					onCasesChange={setCases}
					onRoutesChange={setRoutes}
				/>
			) : page === "services" ? (
				<ServiceManagement
					services={services}
					onAdd={(service) =>
						setServices((items) =>
							items.some((item) => item.id === service.id)
								? items.map((item) => (item.id === service.id ? service : item))
								: [...items, service],
						)
					}
					onDelete={(id) =>
						setServices((items) => items.filter((item) => item.id !== id))
					}
				/>
			) : (
				<ScenarioManagement
					scenarios={scenarios}
					onScenariosChange={setScenarios}
					routes={routes}
					cases={cases}
					relations={scenarioRelations}
					onRelationsChange={setScenarioRelations}
					onActivate={activateScenario}
				/>
			)}
		</AppShell>
	);
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element was not found.");
createRoot(rootElement).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
