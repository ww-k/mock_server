import { Button } from "@ui-sdk/react/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { Input } from "@ui-sdk/react/input";

import type { Route } from "../mock-data";

type RouteDialogProps = {
	route: Route | null;
	onClose: () => void;
	onSave: (route: Route) => void;
};

export function RouteDialog({ route, onClose, onSave }: RouteDialogProps) {
	if (!route) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>
					{route.id === "new" ? "新增 Mock 接口" : "Mock 响应内容"}
				</DialogTitle>
				<DialogDescription>
					配置接口匹配信息和返回内容，保存后立即生效。
				</DialogDescription>
				<RouteForm route={route} onSave={onSave} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function RouteForm({
	route,
	onSave,
}: {
	route: Route;
	onSave: (route: Route) => void;
}) {
	const [draft, setDraft] = React.useState(route);
	return (
		<div className="dialog-form">
			<div className="form-field">
				接口名称
				<Input
					aria-label="接口名称"
					value={draft.name}
					onValueChange={(value) => setDraft({ ...draft, name: value })}
					placeholder="例如：用户详情"
				/>
			</div>
			<div className="form-field">
				接口路径
				<Input
					aria-label="接口路径"
					value={draft.path}
					onValueChange={(value) => setDraft({ ...draft, path: value })}
					placeholder="/api/example"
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
				<textarea
					aria-label="响应 Headers"
					value={draft.responseHeaders}
					onChange={(event) =>
						setDraft({ ...draft, responseHeaders: event.target.value })
					}
				/>
			</div>
			<div className="form-field">
				响应 Body
				<textarea
					aria-label="响应 Body"
					value={draft.responseBody}
					onChange={(event) =>
						setDraft({ ...draft, responseBody: event.target.value })
					}
				/>
			</div>
			<div className="dialog-actions">
				<DialogClose className="secondary-button">取消</DialogClose>
				<Button className="primary-button" onClick={() => onSave(draft)}>
					保存配置
				</Button>
			</div>
		</div>
	);
}

import * as React from "react";
