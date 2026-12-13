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
import { type FormEvent, useState } from "react";

import { useActionState } from "../use-action-state";
import { MultiRoutePicker } from "./route-picker";

import type { CaseInput } from "../api";
import type { IEntityRoute } from "../types";

/** A case as the API stores it plus the routes it is bound to. */
export type CaseDraft = CaseInput & { routeIds: string[] };

/** What the form hands back once its headers text has been parsed. */
export type SavedCase = CaseDraft & { id: string };

/** What the form edits: the headers as JSON text until the draft is saved. */
export type EditableCase = Omit<CaseDraft, "responseHeaders"> & {
	responseHeaders: string;
	id: string;
};

export function CaseEditDialog({
	draft,
	routes = [],
	onClose,
	onSave,
}: {
	/** Null keeps the dialog closed; an id of "new" means it is being created. */
	draft: EditableCase | null;
	routes?: IEntityRoute[];
	onClose: () => void;
	onSave: (draft: SavedCase) => Promise<void>;
}) {
	if (!draft) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog" initialFocus=".dialog-save">
				<DialogTitle>
					{draft.id === "new" ? "新增 Mock 用例" : "编辑 Mock 用例"}
				</DialogTitle>
				<CaseForm draft={draft} routes={routes} onSave={onSave} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

const defaultHeaders = '{\n  "Content-Type": "application/json"\n}';

export function newCaseDraft(): EditableCase {
	return {
		id: "new",
		routeIds: [],
		name: "",
		responseStatus: 200,
		responseHeaders: defaultHeaders,
		responseBody: '{\n  "message": "ok"\n}',
	};
}

/** Renders the headers the API sends as an object into editable JSON text. */
export function headersToText(headers: Record<string, string>): string {
	return Object.keys(headers).length === 0
		? ""
		: JSON.stringify(headers, null, 2);
}

function CaseForm({
	draft,
	routes,
	onSave,
}: {
	draft: EditableCase;
	routes: IEntityRoute[];
	onSave: (draft: SavedCase) => Promise<void>;
}) {
	const [value, setValue] = useState(draft);
	const [headerError, setHeaderError] = useState<string | null>(null);
	const { pending, error, submit } = useActionState();
	const save = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (pending || !value.name.trim()) return;
		let responseHeaders: Record<string, string>;
		if (!value.responseHeaders.trim()) {
			responseHeaders = {};
		} else {
			try {
				const parsed: unknown = JSON.parse(value.responseHeaders);
				if (!isHeaderRecord(parsed)) throw new Error("not a record");
				responseHeaders = parsed;
			} catch {
				setHeaderError(
					'响应 Headers 必须是 JSON 对象，例如 {"Content-Type": "application/json"}',
				);
				return;
			}
		}
		void submit(() =>
			onSave({
				id: value.id,
				routeIds: value.routeIds,
				name: value.name.trim(),
				responseStatus: value.responseStatus || 200,
				responseHeaders,
				responseBody: value.responseBody,
			}),
		);
	};
	return (
		<form className="dialog-form" onSubmit={save}>
			<div className="form-field">
				绑定接口
				<MultiRoutePicker
					ariaLabel="绑定接口"
					routes={routes}
					value={value.routeIds}
					onValueChange={(routeIds) => setValue({ ...value, routeIds })}
				/>
			</div>
			<div className="form-field">
				用例名称
				<Input
					aria-label="用例名称"
					value={value.name}
					onValueChange={(name) => setValue({ ...value, name })}
					placeholder="例如：成功响应"
				/>
			</div>
			<div className="form-field">
				响应状态码
				<Input
					aria-label="响应状态码"
					type="number"
					value={String(value.responseStatus)}
					onValueChange={(status) =>
						setValue({ ...value, responseStatus: Number(status) })
					}
				/>
			</div>
			<div className="form-field">
				响应 Headers
				<Textarea
					aria-label="响应 Headers"
					className="code-textarea"
					value={value.responseHeaders}
					onValueChange={(responseHeaders) => {
						setValue({ ...value, responseHeaders });
						setHeaderError(null);
					}}
					submitShortcut="mod+enter"
				/>
			</div>
			<div className="form-field">
				响应 Body
				<Textarea
					aria-label="响应 Body"
					className="code-textarea"
					value={value.responseBody}
					onValueChange={(responseBody) => setValue({ ...value, responseBody })}
					submitShortcut="mod+enter"
				/>
			</div>
			<div className="dialog-actions">
				{(error || headerError) && (
					<p className="form-error" role="alert">
						{error ?? headerError}
					</p>
				)}
				<DialogClose>取消</DialogClose>
				<Button
					className="primary-button dialog-save"
					type="submit"
					disabled={pending || !value.name.trim()}
					focusableWhenDisabled
				>
					保存配置
				</Button>
			</div>
		</form>
	);
}

function isHeaderRecord(value: unknown): value is Record<string, string> {
	if (typeof value !== "object" || value === null || Array.isArray(value))
		return false;
	return Object.values(value).every((item) => typeof item === "string");
}
