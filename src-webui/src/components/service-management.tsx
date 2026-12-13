import { toast } from "@ui-sdk/react/toast";
import { useState } from "react";

import { api } from "../api";
import { useConfirmDelete } from "../confirm-delete";
import { errorMessage, type Run } from "../use-mock-data";
import { ServiceEditDialog } from "./service-edit-dialog";

import type { IEntityService } from "../types";

export function ServiceManagement({
	services,
	run,
}: {
	services: IEntityService[];
	run: Run;
}) {
	const [editing, setEditing] = useState<IEntityService | null>(null);
	const confirmDelete = useConfirmDelete();
	const save = async (service: {
		name: string;
		code: string;
		baseUrl: string;
	}) => {
		await run(() =>
			editing
				? api.updateService({ ...editing, ...service })
				: api.createService(service),
		);
		toast.success(editing ? "服务已更新" : "服务已创建");
		setEditing(null);
	};
	const remove = async (service: IEntityService) => {
		if (
			!(await confirmDelete({
				title: `删除服务「${service.name}」？`,
				description: "该服务下的接口及其用例绑定也会一并删除。",
			}))
		)
			return;
		try {
			await run(() => api.deleteService(service.id));
			toast.success("服务已删除");
		} catch (error) {
			toast.error("删除服务失败", { description: errorMessage(error) });
		}
	};
	return (
		<section className="content-section">
			<div className="section-heading">
				<ServiceEditDialog onSave={save} />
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
											onClick={() => remove(service)}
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
					onSave={save}
					onClose={() => setEditing(null)}
				/>
			)}
		</section>
	);
}
