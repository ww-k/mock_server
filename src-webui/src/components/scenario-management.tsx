import { Button } from "@ui-sdk/react/button";
import { toast } from "@ui-sdk/react/toast";
import { Plus } from "lucide-react";
import { useState } from "react";

import { api } from "../api";
import { useConfirmDelete } from "../confirm-delete";
import { errorMessage, type Run } from "../use-mock-data";
import { ScenarioBindingsDialog } from "./scenario-bindings-dialog";
import { ScenarioEditorDialog } from "./scenario-editor-dialog";

import type {
	IBoundCase,
	IEntityRoute,
	IEntityScenario,
	IScenarioBinding,
} from "../types";

export function ScenarioManagement({
	scenarios,
	routes,
	cases,
	bindings,
	run,
}: {
	scenarios: IEntityScenario[];
	routes: IEntityRoute[];
	cases: IBoundCase[];
	bindings: IScenarioBinding[];
	run: Run;
}) {
	const [editing, setEditing] = useState<IEntityScenario | null>(null);
	const confirmDelete = useConfirmDelete();
	const [bindingScenario, setBindingScenario] =
		useState<IEntityScenario | null>(null);
	const [activating, setActivating] = useState<string | null>(null);
	const save = async (fields: { name: string; description: string }) => {
		if (!editing) return;
		const isNew = editing.id === "new";
		await run(() =>
			isNew
				? api.createScenario(fields)
				: api.updateScenario({ ...editing, ...fields }),
		);
		toast.success(isNew ? "场景已创建" : "场景已更新");
		setEditing(null);
	};
	const saveBindings = async (
		relations: Omit<IScenarioBinding, "scenarioId">[],
	) => {
		if (!bindingScenario) return;
		await run(() => api.replaceBindings(bindingScenario.id, relations));
		toast.success("场景关联已更新");
		setBindingScenario(null);
	};
	// Applying a scenario rewrites every route's active case server-side.
	const activate = async (scenario: IEntityScenario) => {
		setActivating(scenario.id);
		try {
			await run(() => api.activateScenario(scenario.id));
			toast.success(`已应用场景「${scenario.name}」`);
		} catch (error) {
			toast.error("应用场景失败", { description: errorMessage(error) });
		} finally {
			setActivating(null);
		}
	};
	const remove = async (scenario: IEntityScenario) => {
		const agreed = await confirmDelete({
			title: `删除场景「${scenario.name}」？`,
			description: "场景的接口用例关联会一并移除，接口当前启用的用例不受影响。",
		});
		if (!agreed) return;
		try {
			await run(() => api.deleteScenario(scenario.id));
			toast.success("场景已删除");
		} catch (error) {
			toast.error("删除场景失败", { description: errorMessage(error) });
		}
	};
	return (
		<section className="content-section">
			<div className="section-heading">
				<Button
					className="primary-button"
					onClick={() =>
						setEditing({
							id: "new",
							name: "",
							description: "",
						})
					}
				>
					<Plus className="button-icon" aria-hidden="true" />
					新增场景
				</Button>
			</div>
			<div className="table-wrap">
				<table>
					<thead>
						<tr>
							<th>场景名称</th>
							<th>描述</th>
							<th aria-label="操作" />
						</tr>
					</thead>
					<tbody>
						{scenarios.map((scenario) => (
							<tr key={scenario.id}>
								<td>
									<div className="route-name">{scenario.name}</div>
								</td>
								<td>{scenario.description || "未填写描述"}</td>
								<td>
									<div className="row-actions">
										<button
											type="button"
											disabled={activating !== null}
											onClick={() => activate(scenario)}
										>
											{activating === scenario.id ? "应用中…" : "应用"}
										</button>
										<button
											type="button"
											onClick={() => setBindingScenario(scenario)}
										>
											关联接口用例
										</button>
										<button type="button" onClick={() => setEditing(scenario)}>
											编辑
										</button>
										<button
											type="button"
											className="danger"
											onClick={() => remove(scenario)}
										>
											删除
										</button>
									</div>
								</td>
							</tr>
						))}
					</tbody>
				</table>
				{scenarios.length === 0 && <div className="no-results">暂无场景</div>}
			</div>
			<ScenarioEditorDialog
				scenario={editing}
				onClose={() => setEditing(null)}
				onSave={save}
			/>
			<ScenarioBindingsDialog
				scenario={bindingScenario}
				routes={routes}
				cases={cases}
				relations={bindings}
				onClose={() => setBindingScenario(null)}
				onSave={saveBindings}
			/>
		</section>
	);
}
