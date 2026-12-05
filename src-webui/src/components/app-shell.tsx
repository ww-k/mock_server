import type { ReactNode } from "react";

type AppShellProps = {
	page: "routes" | "services";
	onPageChange: (page: "routes" | "services") => void;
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
						<span className="nav-icon">⌘</span>Mock 接口
					</button>
					<button
						type="button"
						className={page === "services" ? "nav-item active" : "nav-item"}
						onClick={() => onPageChange("services")}
					>
						<span className="nav-icon">↗</span>代理服务
					</button>
				</nav>
			</aside>
			<main className="main-content">
				{children}
			</main>
		</div>
	);
}
