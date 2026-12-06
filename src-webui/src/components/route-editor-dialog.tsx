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
import { useState } from "react";

import type { IEntityRoute, IEntityService } from "../mock-data";

export function RouteEditorDialog({
	route,
	services,
	onClose,
	onSave,
}: {
	route: IEntityRoute | null;
	services: IEntityService[];
	onClose: () => void;
	onSave: (route: IEntityRoute) => void;
}) {
	if (!route) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>
					{route.id === "new" ? "新增 Mock 接口" : "编辑 Mock 接口"}
				</DialogTitle>
				<RouteForm route={route} services={services} onSave={onSave} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function RouteForm({
	route,
	services,
	onSave,
}: {
	route: IEntityRoute;
	services: IEntityService[];
	onSave: (route: IEntityRoute) => void;
}) {
	const [draft, setDraft] = useState(route);
	return (
		<div className="dialog-form">
			<div className="form-field">
				接口名称
				<Input
					aria-label="接口名称"
					value={draft.name}
					onValueChange={(name) => setDraft({ ...draft, name })}
				/>
			</div>
			<div className="form-field">
				所属服务
				<Select
					value={draft.service}
					onValueChange={(service) =>
						service && setDraft({ ...draft, service })
					}
				>
					<SelectTrigger aria-label="所属服务">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{services.map((service) => (
							<SelectItem key={service.id} value={service.id}>
								{service.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="form-field">
				请求方法
				<Select
					value={draft.method}
					onValueChange={(method) => method && setDraft({ ...draft, method })}
				>
					<SelectTrigger aria-label="请求方法">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="GET">GET</SelectItem>
						<SelectItem value="POST">POST</SelectItem>
						<SelectItem value="PUT">PUT</SelectItem>
						<SelectItem value="DELETE">DELETE</SelectItem>
					</SelectContent>
				</Select>
			</div>
			<div className="form-field">
				接口路径
				<Input
					aria-label="接口路径"
					value={draft.path}
					onValueChange={(path) => setDraft({ ...draft, path })}
				/>
			</div>
			<div className="dialog-actions">
				<DialogClose className="secondary-button">取消</DialogClose>
				<Button className="primary-button" onClick={() => onSave(draft)}>
					保存接口
				</Button>
			</div>
		</div>
	);
}
