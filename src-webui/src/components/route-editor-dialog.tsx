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

import { useActionState } from "../use-action-state";
import { ServicePicker } from "./service-picker";

import type { IEntityRoute, IEntityService } from "../types";

export function RouteEditorDialog({
	route,
	services,
	onClose,
	onSave,
}: {
	route: IEntityRoute | null;
	services: IEntityService[];
	onClose: () => void;
	onSave: (route: RouteDraft) => Promise<void>;
}) {
	if (!route) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog" initialFocus=".dialog-save">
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

/** A route as the editor form holds it; the id is "new" before the first save. */
export type RouteDraft = {
	id: string;
	serviceId: string;
	name: string;
	method: string;
	path: string;
	enabled: boolean;
	activeCaseId?: string;
};

function RouteForm({
	route,
	services,
	onSave,
}: {
	route: RouteDraft;
	services: IEntityService[];
	onSave: (route: RouteDraft) => Promise<void>;
}) {
	const [draft, setDraft] = useState(route);
	const { pending, error, submit } = useActionState();
	const canSave =
		!pending &&
		draft.name.trim() !== "" &&
		draft.path.trim() !== "" &&
		!!draft.serviceId;
	return (
		<form
			className="dialog-form"
			onSubmit={(event) => {
				event.preventDefault();
				if (!canSave) return;
				void submit(() =>
					onSave({
						...draft,
						name: draft.name.trim(),
						path: draft.path.trim(),
					}),
				);
			}}
		>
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
				<ServicePicker
					services={services}
					value={draft.serviceId}
					onValueChange={(serviceId) =>
						serviceId && setDraft({ ...draft, serviceId })
					}
				/>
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
				{error && (
					<p className="form-error" role="alert">
						{error}
					</p>
				)}
				<DialogClose>取消</DialogClose>
				<Button
					className="primary-button dialog-save"
					type="submit"
					disabled={!canSave}
					focusableWhenDisabled
				>
					保存接口
				</Button>
			</div>
		</form>
	);
}
