import { Button } from "@ui-sdk/react/button";
import { toast } from "@ui-sdk/react/toast";
import { Plus } from "lucide-react";
import { useState } from "react";

import { api } from "../api";
import { useConfirmDelete } from "../confirm-delete";
import { errorMessage, type Run } from "../use-mock-data";
import {
	CaseEditDialog,
	type EditableCase,
	headersToText,
	newCaseDraft,
	type SavedCase,
} from "./case-edit-dialog";

import type { IBoundCase, IEntityRoute } from "../types";

export function CaseManagement({
	cases,
	routes,
	run,
}: {
	cases: IBoundCase[];
	routes: IEntityRoute[];
	run: Run;
}) {
	const [editing, setEditing] = useState<EditableCase | null>(null);
	const confirmDelete = useConfirmDelete();
	const edit = (mockCase: IBoundCase) =>
		setEditing({
			id: mockCase.id,
			routeIds: [...mockCase.routeIds],
			name: mockCase.name,
			responseStatus: mockCase.responseStatus,
			responseHeaders: headersToText(mockCase.responseHeaders),
			responseBody: mockCase.responseBody,
		});
	const save = async (draft: SavedCase) => {
		const { id, routeIds, ...fields } = draft;
		const isNew = id === "new";
		// The response fields live on the case, while the routes it serves are
		// bindings on each route, so both have to be written.
		const saved = await run(() =>
			isNew ? api.createCase(fields) : api.updateCase(id, fields),
		);
		const before = cases.find((item) => item.id === id)?.routeIds ?? [];
		await syncBindings(run, before, routeIds, saved.id);
		toast.success(isNew ? "用例已创建" : "用例已更新");
		toast.success(isNew ? "用例已创建" : "用例已更新");
		setEditing(null);
	};
	const remove = async (mockCase: IBoundCase) => {
		const agreed = await confirmDelete({
			title: `删除用例「${mockCase.name}」？`,
			description: "接口上已启用该用例的会变为未启用，场景中的关联也会移除。",
		});
		if (!agreed) return;
		try {
			await run(() => api.deleteCase(mockCase.id));
			toast.success("用例已删除");
		} catch (error) {
			toast.error("删除用例失败", { description: errorMessage(error) });
		}
	};
	return (
		<>
			<section className="content-section">
				<div className="section-heading">
					<Button
						className="primary-button"
						onClick={() => setEditing(newCaseDraft())}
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
									mockCase.routeIds.includes(item.id),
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
												<button type="button" onClick={() => edit(mockCase)}>
													编辑
												</button>
												<button
													type="button"
													aria-label={`删除${mockCase.name}`}
													className="danger"
													onClick={() => remove(mockCase)}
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
					{cases.length === 0 && <div className="no-results">暂无用例</div>}
				</div>
			</section>
			<CaseEditDialog
				draft={editing}
				routes={routes}
				onClose={() => setEditing(null)}
				onSave={save}
			/>
		</>
	);
}

/**
 * Rewrites the bindings of every route whose set changed. Unbinding the
 * active case clears it server-side, so no extra route update is needed.
 */
async function syncBindings(
	run: Run,
	before: string[],
	after: string[],
	caseId: string,
) {
	const affected = new Set([...before, ...after]);
	await run(async () => {
		for (const routeId of affected) {
			const route = await api.listRouteCases(routeId);
			const others = route.map((item) => item.id).filter((id) => id !== caseId);
			const next = after.includes(routeId) ? [...others, caseId] : others;
			await api.replaceRouteCases(routeId, next);
		}
	});
}
