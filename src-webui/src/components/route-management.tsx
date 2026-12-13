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
import { toast } from "@ui-sdk/react/toast";
import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { api } from "../api";
import { useConfirmDelete } from "../confirm-delete";
import { errorMessage, type Run } from "../use-mock-data";
import { type RouteDraft, RouteEditorDialog } from "./route-editor-dialog";
import { RouteSetCaseDialog } from "./route-setc-case-dialog";

import type { IBoundCase, IEntityRoute, IEntityService } from "../types";

export function RouteManagement({
	services,
	routes,
	cases,
	run,
}: {
	services: IEntityService[];
	routes: IEntityRoute[];
	/** Every case, with the route ids each one is bound to. */
	cases: IBoundCase[];
	run: Run;
}) {
	const [serviceFilter, setServiceFilter] = useState<string | null>("all");
	const [methodFilter, setMethodFilter] = useState<string | null>("all");
	const [statusFilter, setStatusFilter] = useState<string | null>("enabled");
	const [query, setQuery] = useState("");
	const [editingRoute, setEditingRoute] = useState<RouteDraft | null>(null);
	const confirmDelete = useConfirmDelete();
	const [settingRoute, setSettingRoute] = useState<IEntityRoute | null>(null);
	const filtered = useMemo(
		() =>
			routes.filter(
				(route) =>
					(serviceFilter === "all" || route.serviceId === serviceFilter) &&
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
	// Switching between Mock and proxy only flips the route's enabled flag.
	const toggle = async (route: IEntityRoute, enabled: boolean) => {
		try {
			await run(() => api.updateRoute(route.id, { ...route, enabled }));
		} catch (error) {
			toast.error("更新接口状态失败", { description: errorMessage(error) });
		}
	};
	const saveRoute = async (draft: RouteDraft) => {
		const { id, ...fields } = draft;
		await run(() =>
			id === "new" ? api.createRoute(fields) : api.updateRoute(id, fields),
		);
		toast.success(id === "new" ? "接口已创建" : "接口已更新");
		setEditingRoute(null);
	};
	const removeRoute = async (route: IEntityRoute) => {
		const agreed = await confirmDelete({
			title: `删除接口「${route.name}」？`,
			description: "该接口与用例的绑定关系会一并移除，用例本身保留。",
		});
		if (!agreed) return;
		try {
			await run(() => api.deleteRoute(route.id));
			toast.success("接口已删除");
		} catch (error) {
			toast.error("删除接口失败", { description: errorMessage(error) });
		}
	};
	// The API splits this into binding the cases and picking the active one,
	// and the active case must already be bound when the route is updated.
	const applyCases = async (
		routeId: string,
		boundCaseIds: string[],
		activeCaseId: string | null,
	) => {
		const route = routes.find((item) => item.id === routeId);
		await run(async () => {
			await api.replaceRouteCases(routeId, boundCaseIds);
			if (route)
				await api.updateRoute(routeId, {
					...route,
					activeCaseId: activeCaseId ?? undefined,
				});
		});
		toast.success("接口用例已更新");
		setSettingRoute(null);
	};
	return (
		<>
			<section className="content-section">
				<div className="section-heading">
					<Button
						className="primary-button"
						onClick={() =>
							setEditingRoute({
								id: "new",
								serviceId: services[0]?.id ?? "",
								name: "",
								method: "GET",
								path: "",
								enabled: true,
							})
						}
					>
						<Plus className="button-icon" aria-hidden="true" />
						新增接口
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
							{ value: "all", label: "全部状态" },
							{ value: "enabled", label: "已启用" },
							{ value: "disabled", label: "已禁用" },
						]}
					/>
					<div className="search-field">
						<Search className="search-icon" aria-hidden="true" />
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
												services.find(
													(service) => service.id === route.serviceId,
												)?.name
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
												onCheckedChange={(checked) => toggle(route, checked)}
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
												onClick={() => setSettingRoute(route)}
											>
												设置用例
											</button>
											<button
												type="button"
												aria-label={`编辑${route.name}`}
												onClick={() => setEditingRoute(route)}
											>
												编辑
											</button>
											<button
												type="button"
												className="danger"
												onClick={() => removeRoute(route)}
											>
												删除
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
			<RouteEditorDialog
				route={editingRoute}
				services={services}
				onClose={() => setEditingRoute(null)}
				onSave={saveRoute}
			/>
			<RouteSetCaseDialog
				route={settingRoute}
				cases={cases}
				onClose={() => setSettingRoute(null)}
				onSave={applyCases}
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
