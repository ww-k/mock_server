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
import { useState } from "react";

import { RoutePicker } from "./route-picker";

import type { IEntityCase, IEntityRoute } from "../mock-data";

export function CaseEditDialog({
	route,
	routes = [],
	onClose,
	onSave,
}: {
	route: IEntityCase | null;
	routes?: IEntityRoute[];
	onClose: () => void;
	onSave: (route: IEntityCase) => void;
}) {
	if (!route) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>
					{route.id === "new" ? "新增 Mock 用例" : "Mock 用例响应"}
				</DialogTitle>
				<RouteForm route={route} routes={routes} onSave={onSave} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function RouteForm({
	route,
	routes,
	onSave,
}: {
	route: IEntityCase;
	routes: IEntityRoute[];
	onSave: (route: IEntityCase) => void;
}) {
	const [draft, setDraft] = useState({
		...route,
		routeIds: route.routeIds ?? (route.routeId ? [route.routeId] : []),
	});
	const updateBindings = (value: string[]) =>
		setDraft({ ...draft, routeIds: value, routeId: value[0] ?? "" });
	return (
		<div className="dialog-form">
			<div className="form-field">
				绑定接口
				<RoutePicker
					ariaLabel="绑定接口"
					routes={routes}
					value={draft.routeIds}
					onValueChange={updateBindings}
				/>
			</div>
			<div className="form-field">
				用例名称
				<Input
					aria-label="用例名称"
					value={draft.name}
					onValueChange={(value) => setDraft({ ...draft, name: value })}
					placeholder="例如：成功响应"
				/>
			</div>
			<div className="form-field">
				响应状态码
				<Input
					aria-label="响应状态码"
					type="number"
					value={String(draft.responseStatus)}
					onValueChange={(value) =>
						setDraft({ ...draft, responseStatus: Number(value) || 200 })
					}
				/>
			</div>
			<div className="form-field">
				响应 Headers
				<Textarea
					aria-label="响应 Headers"
					value={draft.responseHeaders}
					onValueChange={(responseHeaders) =>
						setDraft({ ...draft, responseHeaders })
					}
				/>
			</div>
			<div className="form-field">
				响应 Body
				<Textarea
					aria-label="响应 Body"
					value={draft.responseBody}
					onValueChange={(responseBody) => setDraft({ ...draft, responseBody })}
				/>
			</div>
			<div className="dialog-actions">
				<DialogClose>取消</DialogClose>
				<Button className="primary-button" onClick={() => onSave(draft)}>
					保存配置
				</Button>
			</div>
		</div>
	);
}
