import { Button } from "@ui-sdk/react/button";
import { Plus } from "lucide-react";
import { useState } from "react";

import { emptyCase } from "../mock-data";
import { CaseEditDialog } from "./case-edit-dialog";

import type { IEntityCase, IEntityRoute } from "../mock-data";

export function CaseManagement({
	cases,
	routes,
	onCasesChange,
	onRoutesChange,
}: {
	cases: IEntityCase[];
	routes: IEntityRoute[];
	onCasesChange: (cases: IEntityCase[]) => void;
	onRoutesChange: (routes: IEntityRoute[]) => void;
}) {
	const [editing, setEditing] = useState<IEntityCase | null>(null);
	const save = (mockCase: IEntityCase) => {
		const isNew = mockCase.id === "new";
		const saved = {
			...mockCase,
			routeIds:
				mockCase.routeIds ?? (mockCase.routeId ? [mockCase.routeId] : []),
		};
		const savedCase = isNew
			? { ...saved, id: `${saved.routeId || "case"}-${cases.length + 1}` }
			: saved;
		const boundIds = savedCase.routeIds ?? [];
		const next = savedCase.enabled
			? cases.map((item) =>
					(item.routeIds ?? [item.routeId]).some((id) => boundIds.includes(id))
						? { ...item, enabled: item.id === savedCase.id }
						: item,
				)
			: cases;
		onCasesChange(
			isNew
				? [...next, savedCase]
				: next.map((item) => (item.id === savedCase.id ? savedCase : item)),
		);
		if (savedCase.enabled)
			onRoutesChange(
				routes.map((route) =>
					boundIds.includes(route.id)
						? { ...route, activeCaseId: savedCase.id }
						: route,
				),
			);
		setEditing(null);
	};
	const remove = (id: string) => {
		onCasesChange(cases.filter((item) => item.id !== id));
		onRoutesChange(
			routes.map((route) =>
				route.activeCaseId === id
					? { ...route, activeCaseId: undefined }
					: route,
			),
		);
	};
	return (
		<>
			<section className="content-section">
				<div className="section-heading">
					<Button
						className="primary-button"
						onClick={() => setEditing(emptyCase(routes[0]?.id ?? ""))}
					>
						<Plus className="button-icon" aria-hidden="true" />
						新增用例
					</Button>
				</div>
				<div className="table-wrap">
					<table>
						<thead>
							<tr>
								<th>用例名称</th>
								<th>接口</th>
								<th>响应状态</th>
								<th aria-label="操作" />
							</tr>
						</thead>
						<tbody>
							{cases.map((mockCase) => {
								const boundRoutes = routes.filter((item) =>
									(mockCase.routeIds ?? [mockCase.routeId]).includes(item.id),
								);
								return (
									<tr key={mockCase.id}>
										<td>
											<div className="route-name">{mockCase.name}</div>
										</td>
										<td>
											<code className="path">
												{boundRoutes.map((route) => route.name).join("、") ||
													"未绑定接口"}
											</code>
										</td>
										<td>
											<code className="method">{mockCase.responseStatus}</code>
										</td>
										<td>
											<div className="row-actions">
												<button
													type="button"
													onClick={() => setEditing(mockCase)}
												>
													绑定接口
												</button>
												<button
													type="button"
													onClick={() => setEditing(mockCase)}
												>
													编辑
												</button>
												<button
													type="button"
													aria-label={`删除${mockCase.name}`}
													onClick={() => remove(mockCase.id)}
												>
													删除
												</button>
											</div>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			</section>
			<CaseEditDialog
				route={editing}
				routes={routes}
				onClose={() => setEditing(null)}
				onSave={save}
			/>
		</>
	);
}
