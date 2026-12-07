import { Button } from "@ui-sdk/react/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Input } from "@ui-sdk/react/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select";
import { Textarea } from "@ui-sdk/react/textarea";
import { Plus } from "lucide-react";
import { useState } from "react";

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
			{editing && (
				<ScenarioDialog
					scenario={editing}
					onClose={() => setEditing(null)}
					onSave={save}
				/>
			)}
			{bindingScenario && (
				<ScenarioBindingsDialog
					scenario={bindingScenario}
					routes={routes}
					cases={cases}
					relations={relations}
					onClose={() => setBindingScenario(null)}
					onSave={(scenarioRelations) => {
						onRelationsChange([
							...relations.filter(
								(relation) => relation.scenarioId !== bindingScenario.id,
							),
							...scenarioRelations,
						]);
						setBindingScenario(null);
					}}
				/>
			)}
		</section>
	);
}

function ScenarioDialog({
	scenario,
	onClose,
	onSave,
}: {
	scenario: IEntityScenario;
	onClose: () => void;
	onSave: (scenario: IEntityScenario) => void;
}) {
	const [draft, setDraft] = useState(scenario);
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>
					{scenario.id === "new" ? "新增业务场景" : "编辑业务场景"}
				</DialogTitle>
				<div className="dialog-form">
					<div className="form-field">
						场景名称
						<Input
							aria-label="场景名称"
							value={draft.name}
							onValueChange={(name) => setDraft({ ...draft, name })}
							placeholder="例如：下单成功流程"
						/>
					</div>
					<div className="form-field">
						场景描述
						<Textarea
							aria-label="场景描述"
							value={draft.description}
							onValueChange={(description) =>
								setDraft({ ...draft, description })
							}
						/>
					</div>
					<div className="dialog-actions">
						<DialogClose>取消</DialogClose>
						<Button className="primary-button" onClick={() => onSave(draft)}>
							保存场景
						</Button>
					</div>
				</div>
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

type BindingRow = ScenarioRouteCaseRelation & { id: string };
let bindingRowSequence = 0;

function ScenarioBindingsDialog({
	scenario,
	routes,
	cases,
	relations,
	onClose,
	onSave,
}: {
	scenario: IEntityScenario;
	routes: IEntityRoute[];
	cases: IEntityCase[];
	relations: ScenarioRouteCaseRelation[];
	onClose: () => void;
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
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog scenario-bindings-dialog">
				<DialogTitle>关联接口用例</DialogTitle>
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
												<Select
													value={row.routeId || null}
													onValueChange={(routeId) =>
														updateRow(index, {
															routeId: routeId ?? "",
															caseId: "",
														})
													}
													placeholder="请选择接口"
												>
													<SelectTrigger aria-label="接口">
														<SelectValue />
													</SelectTrigger>
													<SelectContent>
														{routes.map((route) => (
															<SelectItem key={route.id} value={route.id}>
																{route.name}
															</SelectItem>
														))}
													</SelectContent>
												</Select>
											</td>
											<td>
												<Select
													value={row.caseId || null}
													onValueChange={(caseId) =>
														updateRow(index, { caseId: caseId ?? "" })
													}
													placeholder="请选择用例"
													disabled={!row.routeId}
												>
													<SelectTrigger aria-label="用例">
														<SelectValue />
													</SelectTrigger>
													<SelectContent>
														{availableCases.map((mockCase) => (
															<SelectItem key={mockCase.id} value={mockCase.id}>
																{mockCase.name}
															</SelectItem>
														))}
													</SelectContent>
												</Select>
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
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}
