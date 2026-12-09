import { useState } from "react";

import { ServiceEditDialog } from "./service-edit-dialog";

import type { IEntityService } from "../mock-data";

export function ServiceManagement({
	services,
	onAdd,
	onDelete,
}: {
	services: IEntityService[];
	onAdd: (service: IEntityService) => void;
	onDelete: (id: string) => void;
}) {
	const [editing, setEditing] = useState<IEntityService | null>(null);
	const save = (service: IEntityService) => {
		onAdd(service);
		setEditing(null);
	};
	return (
		<section className="content-section">
			<div className="section-heading">
				<ServiceEditDialog onAdd={onAdd} />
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
										<button type="button" onClick={() => setEditing(service)}>
											编辑
										</button>
										<button
											type="button"
											className="danger"
											onClick={() => onDelete(service.id)}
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
				<ServiceEditDialog
					service={editing}
					triggerLabel="编辑服务"
					onAdd={save}
					onClose={() => setEditing(null)}
				/>
			)}
		</section>
	);
}
