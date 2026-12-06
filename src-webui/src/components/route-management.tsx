import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { useMemo, useState } from "react";

import { emptyCase } from "../mock-data";
import { RouteDialog } from "./route-dialog";

import type { IEntityCase, IEntityRoute, IEntityService } from "../mock-data";

export function RouteManagement({
	services,
	routes,
	onRoutesChange,
	cases,
	onCasesChange,
}: {
	services: IEntityService[];
	routes: IEntityRoute[];
	onRoutesChange: (routes: IEntityRoute[]) => void;
	cases: IEntityCase[];
	onCasesChange: (cases: IEntityCase[]) => void;
}) {
	const [serviceFilter, setServiceFilter] = useState<string | null>("all");
	const [methodFilter, setMethodFilter] = useState<string | null>("all");
	const [statusFilter, setStatusFilter] = useState<string | null>("enabled");
	const [query, setQuery] = useState("");
	const [editing, setEditing] = useState<IEntityCase | null>(null);
	const filtered = useMemo(
		() =>
			routes.filter(
				(route) =>
					(serviceFilter === "all" || route.service === serviceFilter) &&
					(methodFilter === "all" || route.method === methodFilter) &&
					(statusFilter === "all" ||
						(statusFilter === "enabled" ? route.enabled : !route.enabled)) &&
					(!query ||
						`${route.name} ${route.path}`
							.toLowerCase()
							.includes(query.toLowerCase())),
			),
		[routes, serviceFilter, methodFilter, statusFilter, query],
	);
	const toggle = (id: string, enabled: boolean) =>
		onRoutesChange(
			routes.map((route) => (route.id === id ? { ...route, enabled } : route)),
		);
	const save = (mockCase: IEntityCase) => {
		const isNew = mockCase.id === "new";
		const savedCase = isNew
			? { ...mockCase, id: `${mockCase.routeId}-case-${cases.length + 1}` }
			: mockCase;
		const nextCases = savedCase.enabled
			? cases.map((item) =>
					item.routeId === savedCase.routeId
						? { ...item, enabled: item.id === savedCase.id }
						: item,
				)
			: cases;
		onCasesChange(
			isNew
				? [...nextCases, savedCase]
				: nextCases.map((item) =>
						item.id === savedCase.id ? savedCase : item,
					),
		);
		if (savedCase.enabled)
			onRoutesChange(
				routes.map((route) =>
					route.id === savedCase.routeId
						? { ...route, activeCaseId: savedCase.id }
						: route,
				),
			);
		setEditing(null);
	};
	return (
		<>
			<section className="content-section">
				<div className="section-heading">
					<Button
						className="primary-button"
						onClick={() => setEditing(emptyCase(routes[0]?.id ?? ""))}
					>
						＋ 新增接口
					</Button>
				</div>
				<div className="filter-bar">
					<FilterSelect
						label="服务"
						value={serviceFilter}
						onChange={setServiceFilter}
						options={[
							{ value: "all", label: "全部服务" },
							...services.map((service) => ({
								value: service.id,
								label: service.name,
							})),
						]}
					/>
					<FilterSelect
						label="方法"
						value={methodFilter}
						onChange={setMethodFilter}
						options={[
							{ value: "all", label: "全部方法" },
							{ value: "GET", label: "GET" },
							{ value: "POST", label: "POST" },
						]}
					/>
					<FilterSelect
						label="状态"
						value={statusFilter}
						onChange={setStatusFilter}
						options={[
							{ value: "enabled", label: "已启用" },
							{ value: "disabled", label: "已禁用" },
						]}
					/>
					<div className="search-field">
						<span>⌕</span>
						<Input
							aria-label="搜索接口名称或路径"
							placeholder="搜索接口名称或路径"
							value={query}
							onValueChange={setQuery}
						/>
					</div>
				</div>
				<div className="table-wrap">
					<table>
						<thead>
							<tr>
								<th>接口名称</th>
								<th>服务</th>
								<th>请求方法</th>
								<th>接口路径</th>
								<th>启用用例</th>
								<th>状态</th>
								<th aria-label="操作" />
							</tr>
						</thead>
						<tbody>
							{filtered.map((route) => (
								<tr key={route.id}>
									<td>
										<div className="route-name">{route.name}</div>
									</td>
									<td>
										<span className="service-tag">
											{
												services.find((service) => service.id === route.service)
													?.name
											}
										</span>
									</td>
									<td>
										<code className={`method ${route.method.toLowerCase()}`}>
											{route.method}
										</code>
									</td>
									<td>
										<code className="path">{route.path || "未填写路径"}</code>
									</td>
									<td>
										{cases.find(
											(mockCase) => mockCase.id === route.activeCaseId,
										)?.name ?? "未启用用例"}
									</td>
									<td>
										<div className="switch-label">
											<Switch
												aria-label={`${route.name} Mock 状态`}
												checked={route.enabled}
												onCheckedChange={(checked) => toggle(route.id, checked)}
											>
												<SwitchThumb />
											</Switch>
											<span>{route.enabled ? "Mock" : "代理"}</span>
										</div>
									</td>
									<td>
										<div className="row-actions">
											<button
												type="button"
												onClick={() =>
													setEditing(
														cases.find(
															(mockCase) => mockCase.id === route.activeCaseId,
														) ?? emptyCase(route.id),
													)
												}
											>
												查看用例
											</button>
											<button
												type="button"
												aria-label={`编辑${route.name}`}
												onClick={() =>
													setEditing(
														cases.find(
															(mockCase) => mockCase.id === route.activeCaseId,
														) ?? emptyCase(route.id),
													)
												}
											>
												⋯
											</button>
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
					{filtered.length === 0 && (
						<div className="no-results">没有匹配的接口</div>
					)}
				</div>
			</section>
			<RouteDialog
				route={editing}
				onClose={() => setEditing(null)}
				onSave={save}
			/>
		</>
	);
}

function FilterSelect({
	label,
	value,
	onChange,
	options,
}: {
	label: string;
	value: string | null;
	onChange: (value: string | null) => void;
	options: { value: string; label: string }[];
}) {
	return (
		<div className="filter-select">
			<span className="filter-label">{label}</span>
			<Select value={value} onValueChange={onChange}>
				<SelectTrigger aria-label={label}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{options.map((option) => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}
