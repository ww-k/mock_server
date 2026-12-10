import { Button } from "@ui-sdk/react/button";
import { Plus } from "lucide-react";
import { useState } from "react";

import { ScenarioBindingsDialog } from "./scenario-bindings-dialog";
import { ScenarioEditorDialog } from "./scenario-editor-dialog";

import type {
	IEntityCase,
	IEntityRoute,
	IEntityScenario,
	ScenarioRouteCaseRelation,
} from "../mock-data";

export function ScenarioManagement({
	scenarios,
	onActivate,
	onScenariosChange,
	routes,
	cases,
	relations,
	onRelationsChange,
}: {
	scenarios: IEntityScenario[];
	onActivate: (scenario: IEntityScenario) => void;
	onScenariosChange: (scenarios: IEntityScenario[]) => void;
	routes: IEntityRoute[];
	cases: IEntityCase[];
	relations: ScenarioRouteCaseRelation[];
	onRelationsChange: (relations: ScenarioRouteCaseRelation[]) => void;
}) {
	const [editing, setEditing] = useState<IEntityScenario | null>(null);
	const [bindingScenario, setBindingScenario] =
		useState<IEntityScenario | null>(null);
	const save = (scenario: IEntityScenario) => {
		onScenariosChange(
			scenario.id === "new"
				? [
						...scenarios,
						{ ...scenario, id: `scenario-${scenarios.length + 1}` },
					]
				: scenarios.map((item) => (item.id === scenario.id ? scenario : item)),
		);
		setEditing(null);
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
										<button type="button" onClick={() => onActivate(scenario)}>
											应用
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
											onClick={() => {
												onScenariosChange(
													scenarios.filter((item) => item.id !== scenario.id),
												);
												onRelationsChange(
													relations.filter(
														(relation) => relation.scenarioId !== scenario.id,
													),
												);
											}}
										>
											删除
										</button>
									</div>
								</td>
							</tr>
						))}
					</tbody>
				</table>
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
				relations={relations}
				onClose={() => setBindingScenario(null)}
				onSave={(scenarioRelations) => {
					if (!bindingScenario) return;
					onRelationsChange([
						...relations.filter(
							(relation) => relation.scenarioId !== bindingScenario.id,
						),
						...scenarioRelations,
					]);
					setBindingScenario(null);
				}}
			/>
		</section>
	);
}
