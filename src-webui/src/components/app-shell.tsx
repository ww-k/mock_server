import { ArrowUpRight, TestTube, Webhook, Workflow } from "lucide-react";

import type { ReactNode } from "react";

export type Page = "routes" | "services" | "scenarios" | "cases";

type AppShellProps = {
	page: Page;
	onPageChange: (page: Page) => void;
	children: ReactNode;
};

export function AppShell({ page, onPageChange, children }: AppShellProps) {
	return (
		<div className="app-shell">
			<aside className="sidebar">
				<div className="brand">
					<div className="brand-mark">M</div>
					<div>
						<strong>Mock Server</strong>
					</div>
				</div>
				<nav aria-label="主导航">
					<button
						type="button"
						className={page === "routes" ? "nav-item active" : "nav-item"}
						onClick={() => onPageChange("routes")}
					>
						<Webhook className="nav-icon" aria-hidden="true" />
						Mock 接口
					</button>
					<button
						type="button"
						className={page === "cases" ? "nav-item active" : "nav-item"}
						onClick={() => onPageChange("cases")}
					>
						<TestTube className="nav-icon" aria-hidden="true" />
						Mock 用例
					</button>
					<button
						type="button"
						className={page === "services" ? "nav-item active" : "nav-item"}
						onClick={() => onPageChange("services")}
					>
						<ArrowUpRight className="nav-icon" aria-hidden="true" />
						代理服务
					</button>
					<button
						type="button"
						className={page === "scenarios" ? "nav-item active" : "nav-item"}
						onClick={() => onPageChange("scenarios")}
					>
						<Workflow className="nav-icon" aria-hidden="true" />
						业务场景
					</button>
				</nav>
			</aside>
			<main className="main-content">{children}</main>
		</div>
	);
}
