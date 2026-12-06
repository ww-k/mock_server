import { Button } from "@ui-sdk/react/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select";
import { useState } from "react";

import type { IEntityCase, IEntityRoute, IEntityScenario } from "../mock-data";

export function ScenarioManagement({
	scenarios,
	activeScenarioId,
	onActivate,
	onDeactivate,
	onScenariosChange,
	routes,
	cases,
}: {
	scenarios: IEntityScenario[];
	activeScenarioId: string | null;
	onActivate: (scenario: IEntityScenario) => void;
	onDeactivate: () => void;
	onScenariosChange: (scenarios: IEntityScenario[]) => void;
	routes: IEntityRoute[];
	cases: IEntityCase[];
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
							caseBindings: {},
						})
					}
				>
					＋ 新增场景
				</Button>
			</div>
			<div className="table-wrap">
				<table>
					<thead>
						<tr>
							<th>场景名称</th>
							<th>描述</th>
							<th>关联接口</th>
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
								<td>{Object.keys(scenario.caseBindings).length} 个接口</td>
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
											onClick={() =>
												onScenariosChange(
													scenarios.filter((item) => item.id !== scenario.id),
												)
											}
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
					onClose={() => setBindingScenario(null)}
					onSave={(caseBindings) => {
						onScenariosChange(
							scenarios.map((item) =>
								item.id === bindingScenario.id
									? { ...item, caseBindings }
									: item,
							),
						);
						setBindingScenario(null);
					}}
				/>
			)}
			{activeScenarioId && (
				<button
					type="button"
					className="scenario-deactivate"
					onClick={onDeactivate}
				>
					停用当前场景
				</button>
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
						<DialogClose className="secondary-button">取消</DialogClose>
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

type BindingRow = { id: string; routeId: string; caseId: string };
let bindingRowSequence = 0;

function ScenarioBindingsDialog({
	scenario,
	routes,
	cases,
	onClose,
	onSave,
}: {
	scenario: IEntityScenario;
	routes: IEntityRoute[];
	cases: IEntityCase[];
	onClose: () => void;
	onSave: (caseBindings: Record<string, string>) => void;
}) {
	const [rows, setRows] = useState<BindingRow[]>(() =>
		Object.entries(scenario.caseBindings).map(([routeId, caseId]) => ({
			id: routeId,
			routeId,
			caseId,
		})),
	);
	const updateRow = (index: number, update: Partial<BindingRow>) =>
		setRows((items) =>
			items.map((item, itemIndex) =>
				itemIndex === index ? { ...item, ...update } : item,
			),
		);
	const save = () => {
		const caseBindings = rows.reduce<Record<string, string>>(
			(bindings, row) => {
				if (row.routeId && row.caseId) bindings[row.routeId] = row.caseId;
				return bindings;
			},
			{},
		);
		onSave(caseBindings);
	};
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog scenario-bindings-dialog">
				<DialogTitle>关联接口用例</DialogTitle>
				<div className="dialog-form binding-form">
					<div className="binding-toolbar">
						<Button
							className="secondary-button"
							onClick={() =>
								setRows((items) => [
									...items,
									{
										id: `new-${++bindingRowSequence}`,
										routeId: "",
										caseId: "",
									},
								])
							}
						>
							＋ 添加接口用例
						</Button>
					</div>
					<div className="table-wrap binding-table-wrap">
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
					<DialogClose className="secondary-button">取消</DialogClose>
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
