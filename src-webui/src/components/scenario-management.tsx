import { Button } from "@ui-sdk/react/button";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";

import type { IEntityScenario } from "../mock-data";

export function ScenarioManagement({
	scenarios,
	activeScenarioId,
	onActivate,
	onDeactivate,
}: {
	scenarios: IEntityScenario[];
	activeScenarioId: string | null;
	onActivate: (scenario: IEntityScenario) => void;
	onDeactivate: () => void;
}) {
	return (
		<section className="content-section">
			<div className="section-heading">
				<Button className="primary-button">＋ 新增场景</Button>
			</div>
			<div className="table-wrap">
				<table>
					<thead>
						<tr>
							<th>场景名称</th>
							<th>关联接口</th>
							<th>状态</th>
							<th></th>
						</tr>
					</thead>
					<tbody>
						{scenarios.map((scenario) => (
							<tr key={scenario.id}>
								<td>
									<div className="route-name">{scenario.name}</div>
								</td>
								<td>{Object.keys(scenario.caseBindings).length} 个接口</td>
								<td>
									<div className="switch-label">
										<Switch
											aria-label={`${scenario.name} 启用状态`}
											checked={activeScenarioId === scenario.id}
											onCheckedChange={(checked) =>
												checked ? onActivate(scenario) : onDeactivate()
											}
										>
											<SwitchThumb />
										</Switch>
										<span>
											{activeScenarioId === scenario.id ? "启用" : "禁用"}
										</span>
									</div>
								</td>
								<td>
									<div className="row-actions">
										<button type="button">编辑</button>
										<button type="button" className="danger">
											删除
										</button>
									</div>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}
