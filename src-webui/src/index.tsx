import { Button } from "@ui-sdk/react/button";
import { OverlayHost } from "@ui-sdk/react/overlays";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@ui-sdk/core/web.css";

import { AppShell, type Page } from "./components/app-shell";
import { CaseManagement } from "./components/case-management";
import { RouteManagement } from "./components/route-management";
import { ScenarioManagement } from "./components/scenario-management";
import { ServiceManagement } from "./components/service-management";
import { ConfirmDeleteProvider } from "./confirm-delete";
import { errorMessage, useMockData } from "./use-mock-data";
import "./styles.css";

function App() {
	const [page, setPage] = useState<Page>("routes");
	const store = useMockData();
	return (
		<>
			<AppShell page={page} onPageChange={setPage}>
				{store.status === "loading" ? (
					<LoadState />
				) : store.status === "error" ? (
					<LoadError
						message={errorMessage(store.loadError)}
						onRetry={store.refresh}
					/>
				) : (
					<PageContent page={page} store={store} />
				)}
			</AppShell>
			<OverlayHost />
		</>
	);
}

function PageContent({
	page,
	store,
}: {
	page: Page;
	store: ReturnType<typeof useMockData>;
}) {
	const { data } = store;
	if (page === "routes")
		return (
			<RouteManagement
				services={data.services}
				routes={data.routes}
				cases={data.cases}
				run={store.run}
			/>
		);
	if (page === "cases")
		return (
			<CaseManagement cases={data.cases} routes={data.routes} run={store.run} />
		);
	if (page === "services")
		return <ServiceManagement services={data.services} run={store.run} />;
	return (
		<ScenarioManagement
			scenarios={data.scenarios}
			routes={data.routes}
			cases={data.cases}
			bindings={data.bindings}
			run={store.run}
		/>
	);
}

function LoadState() {
	return (
		<section className="content-section">
			<div className="load-state" role="status" aria-live="polite">
				<strong>正在加载</strong>
			</div>
		</section>
	);
}

function LoadError({
	message,
	onRetry,
}: {
	message: string;
	// Returning the promise keeps the button pending, so a retry cannot stack.
	onRetry: () => Promise<void>;
}) {
	return (
		<section className="content-section">
			<div className="load-state" role="alert">
				<strong>加载失败</strong>
				<p>{message}</p>
				<Button className="primary-button" onClick={onRetry}>
					重试
				</Button>
			</div>
		</section>
	);
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element was not found.");
createRoot(rootElement).render(
	<StrictMode>
		<ConfirmDeleteProvider>
			<App />
		</ConfirmDeleteProvider>
	</StrictMode>,
);
