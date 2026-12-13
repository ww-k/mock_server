import { Button } from "@ui-sdk/react/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { useState } from "react";

import { useActionState } from "../use-action-state";
import { CasePicker } from "./case-picker";
import { RoutePicker } from "./route-picker";

import type {
	IBoundCase,
	IEntityRoute,
	IEntityScenario,
	IScenarioBinding,
} from "../types";

type BindingRow = IScenarioBinding & { id: string };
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
	cases: IBoundCase[];
	relations: IScenarioBinding[];
	onClose: () => void;
	onSave: (relations: IScenarioBinding[]) => Promise<void>;
}) {
	if (!scenario) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent
				className="edit-dialog scenario-bindings-dialog"
				initialFocus=".dialog-save"
			>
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
	cases: IBoundCase[];
	relations: IScenarioBinding[];
	onSave: (relations: IScenarioBinding[]) => Promise<void>;
}) {
	const [rows, setRows] = useState<BindingRow[]>(() =>
		relations
			.filter((relation) => relation.scenarioId === scenario.id)
			.map((relation) => ({ ...relation, id: relation.routeId })),
	);
	const { pending, error, submit } = useActionState();
	const [formError, setFormError] = useState<string | null>(null);
	const updateRow = (index: number, update: Partial<BindingRow>) =>
		setRows((items) =>
			items.map((item, itemIndex) =>
				itemIndex === index ? { ...item, ...update } : item,
			),
		);
	const save = () => {
		const next = rows
			.filter((row) => row.routeId && row.caseId)
			.map(({ id: _id, ...relation }) => ({
				...relation,
				scenarioId: scenario.id,
			}));
		const duplicate =
			new Set(next.map((row) => row.routeId)).size !== next.length;
		if (duplicate) {
			setFormError("同一接口只能关联一个用例");
			return;
		}
		setFormError(null);
		if (pending) return;
		void submit(() => onSave(next));
	};
	return (
		<form
			className="binding-form"
			onSubmit={(event) => {
				event.preventDefault();
				save();
			}}
		>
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
							// Any case can be picked for the route; the bound ones come first.
							const boundCases = cases.filter((item) =>
								item.routeIds.includes(row.routeId),
							);
							return (
								<tr key={row.id}>
									<td>
										<RoutePicker
											ariaLabel="接口"
											routes={routes}
											value={row.routeId || null}
											onValueChange={(routeId) =>
												updateRow(index, { routeId: routeId ?? "" })
											}
										/>
									</td>
									<td>
										<CasePicker
											ariaLabel="用例"
											cases={cases}
											groups={[{ label: "已绑定", cases: boundCases }]}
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
														items.filter((_, itemIndex) => itemIndex !== index),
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
			<div className="dialog-actions">
				{(error || formError) && (
					<p className="form-error" role="alert">
						{error ?? formError}
					</p>
				)}
				<DialogClose>取消</DialogClose>
				<Button
					className="primary-button dialog-save"
					type="submit"
					disabled={pending}
					focusableWhenDisabled
				>
					保存关联
				</Button>
			</div>
		</form>
	);
}
