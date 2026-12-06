import { AddServiceDialog } from "./add-service-dialog";

import type { IEntityService } from "../mock-data";

export function ServiceManagement({
	services,
	onAdd,
}: {
	services: IEntityService[];
	onAdd: (service: IEntityService) => void;
}) {
	return (
		<section className="content-section">
			<div className="section-heading">
				<AddServiceDialog onAdd={onAdd} />
			</div>
			<div className="table-wrap">
				<table>
					<thead>
						<tr>
							<th>服务名称</th>
							<th>服务代码</th>
							<th>Base URL</th>
							<th aria-label="操作" />
						</tr>
					</thead>
					<tbody>
						{services.map((service) => (
							<tr key={service.id}>
								<td>
									<div className="route-name">{service.name}</div>
								</td>
								<td>
									<code className="path">{service.code}</code>
								</td>
								<td>
									<code className="path">{service.baseUrl}</code>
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
