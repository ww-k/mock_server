import { Button } from "@ui-sdk/react/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { useState } from "react";

import { CasePicker } from "./case-picker";
import { RoutePicker } from "./route-picker";

import type {
	IEntityCase,
	IEntityRoute,
	IEntityScenario,
	ScenarioRouteCaseRelation,
} from "../mock-data";

type BindingRow = ScenarioRouteCaseRelation & { id: string };
let bindingRowSequence = 0;

export function ScenarioBindingsDialog({
	scenario,
	routes,
	cases,
	relations,
	onClose,
	onSave,
}: {
	scenario: IEntityScenario | null;
	routes: IEntityRoute[];
	cases: IEntityCase[];
	relations: ScenarioRouteCaseRelation[];
	onClose: () => void;
	onSave: (relations: ScenarioRouteCaseRelation[]) => void;
}) {
	if (!scenario) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog scenario-bindings-dialog">
				<DialogTitle>关联接口用例</DialogTitle>
				<BindingsForm
					key={scenario.id}
					scenario={scenario}
					routes={routes}
					cases={cases}
					relations={relations}
					onSave={onSave}
				/>
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function BindingsForm({
	scenario,
	routes,
	cases,
	relations,
	onSave,
}: {
	scenario: IEntityScenario;
	routes: IEntityRoute[];
	cases: IEntityCase[];
	relations: ScenarioRouteCaseRelation[];
	onSave: (relations: ScenarioRouteCaseRelation[]) => void;
}) {
	const [rows, setRows] = useState<BindingRow[]>(() =>
		relations
			.filter((relation) => relation.scenarioId === scenario.id)
			.map((relation) => ({ ...relation, id: relation.routeId })),
	);
	const updateRow = (index: number, update: Partial<BindingRow>) =>
		setRows((items) =>
			items.map((item, itemIndex) =>
				itemIndex === index ? { ...item, ...update } : item,
			),
		);
	const save = () => {
		onSave(
			rows
				.filter((row) => row.routeId && row.caseId)
				.map(({ id: _id, ...relation }) => ({
					...relation,
					scenarioId: scenario.id,
				})),
		);
	};
	return (
		<>
			<div className="binding-form">
				<div className="section-heading">
					<Button
						className="primary-button"
						onClick={() =>
							setRows((items) => [
								...items,
								{
									id: `new-${++bindingRowSequence}`,
									scenarioId: scenario.id,
									routeId: "",
									caseId: "",
								},
							])
						}
					>
						＋ 添加接口用例
					</Button>
				</div>
				<div className="table-wrap">
					<table>
						<thead>
							<tr>
								<th>接口</th>
								<th>用例</th>
								<th aria-label="操作" />
							</tr>
						</thead>
						<tbody>
							{rows.map((row, index) => {
								const availableCases = cases.filter((item) =>
									(item.routeIds ?? [item.routeId]).includes(row.routeId),
								);
								return (
									<tr key={row.id}>
										<td>
											<RoutePicker
												ariaLabel="接口"
												routes={routes}
												value={row.routeId ? [row.routeId] : []}
												onValueChange={(routeIds) =>
													updateRow(index, {
														routeId: routeIds[0] ?? "",
														caseId: "",
													})
												}
											/>
										</td>
										<td>
											<CasePicker
												ariaLabel="用例"
												cases={availableCases}
												value={row.caseId || null}
												onValueChange={(caseId) =>
													updateRow(index, { caseId: caseId ?? "" })
												}
												disabled={!row.routeId}
											/>
										</td>
										<td>
											<div className="row-actions">
												<button
													type="button"
													className="danger"
													onClick={() =>
														setRows((items) =>
															items.filter(
																(_, itemIndex) => itemIndex !== index,
															),
														)
													}
												>
													删除
												</button>
											</div>
										</td>
									</tr>
								);
							})}
							{rows.length === 0 && (
								<tr>
									<td colSpan={3} className="no-results">
										暂无关联接口用例
									</td>
								</tr>
							)}
						</tbody>
					</table>
				</div>
			</div>
			<div className="dialog-actions">
				<DialogClose>取消</DialogClose>
				<Button className="primary-button" onClick={save}>
					保存关联
				</Button>
			</div>
		</>
	);
}
