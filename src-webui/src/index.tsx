import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import "@ui-sdk/core/web.css";
import { AppShell } from "./components/app-shell";
import { RouteManagement } from "./components/route-management";
import { ServiceManagement } from "./components/service-management";
import {
	initialRoutes,
	initialServices,
	type Route,
	type Service,
} from "./mock-data";
import "./styles.css";

function App() {
	const [page, setPage] = useState<"routes" | "services">("routes");
	const [services, setServices] = useState<Service[]>(initialServices);
	const [routes, setRoutes] = useState<Route[]>(initialRoutes);
	return (
		<AppShell page={page} onPageChange={setPage}>
			{page === "routes" ? (
				<RouteManagement
					services={services}
					routes={routes}
					onRoutesChange={setRoutes}
				/>
			) : (
				<ServiceManagement
					services={services}
					onAdd={(service) => setServices((items) => [...items, service])}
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
