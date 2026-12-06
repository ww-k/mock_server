import { Button } from "@ui-sdk/react/button";
import { useState } from "react";

import { emptyCase } from "../mock-data";
import { RouteDialog } from "./route-dialog";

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
		const saved = isNew
			? { ...mockCase, id: `${mockCase.routeId}-case-${cases.length + 1}` }
			: mockCase;
		const next = saved.enabled
			? cases.map((item) =>
				item.routeId === saved.routeId
					? { ...item, enabled: item.id === saved.id }
					: item,
			)
			: cases;
		onCasesChange(
			isNew
				? [...next, saved]
				: next.map((item) => (item.id === saved.id ? saved : item)),
		);
		if (saved.enabled)
			onRoutesChange(
				routes.map((route) =>
					route.id === saved.routeId
						? { ...route, activeCaseId: saved.id }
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
						＋ 新增用例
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
								const route = routes.find(
									(item) => item.id === mockCase.routeId,
								);
								return (
									<tr key={mockCase.id}>
										<td>
											<div className="route-name">{mockCase.name}</div>
										</td>
										<td>
											<code className="path">{route?.name}</code>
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
													编辑
												</button>
												<button
													type="button"
													aria-label={`删除${mockCase.name}`}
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
			<RouteDialog
				route={editing}
				onClose={() => setEditing(null)}
				onSave={save}
			/>
		</>
	);
}
