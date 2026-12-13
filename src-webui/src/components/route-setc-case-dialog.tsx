import { Button } from "@ui-sdk/react/button";
import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { useState } from "react";

import { useActionState } from "../use-action-state";
import { CasePicker } from "./case-picker";

import type { IBoundCase, IEntityRoute } from "../types";

export function RouteSetCaseDialog({
	route,
	cases,
	onClose,
	onSave,
}: {
	route: IEntityRoute | null;
	/** Every case, with the route ids each one is bound to. */
	cases: IBoundCase[];
	onClose: () => void;
	/** Stores the active case; rejects to keep the dialog open. */
	onSave: (routeId: string, activeCaseId: string | null) => Promise<void>;
}) {
	if (!route) return null;
	// Any case can be active; the bound ones are just listed first.
	const boundCases = cases.filter((item) => item.routeIds.includes(route.id));
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog" initialFocus=".dialog-save">
				<DialogTitle>设置接口用例</DialogTitle>
				<ActiveCaseForm
					route={route}
					cases={cases}
					groups={[{ label: "已绑定", cases: boundCases }]}
					onSave={onSave}
				/>
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function ActiveCaseForm({
	route,
	cases,
	groups,
	onSave,
}: {
	route: IEntityRoute;
	/** Every case. */
	cases: IBoundCase[];
	/** The bound cases, shown before the others as a shortcut. */
	groups: { label: string; cases: IBoundCase[] }[];
	onSave: (routeId: string, activeCaseId: string | null) => Promise<void>;
}) {
	const [activeCaseId, setActiveCaseId] = useState<string | null>(
		route.activeCaseId ?? null,
	);
	const { pending, error, submit } = useActionState();
	return (
		<form
			className="dialog-form"
			onSubmit={(event) => {
				event.preventDefault();
				if (pending) return;
				void submit(() => onSave(route.id, activeCaseId));
			}}
		>
			<div className="form-field">
				启用用例
				{cases.length === 0 ? (
					<span className="muted">暂无用例，请先在「Mock 用例」中创建</span>
				) : (
					<CasePicker
						ariaLabel="启用用例"
						cases={cases}
						groups={groups}
						value={activeCaseId}
						onValueChange={setActiveCaseId}
					/>
				)}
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
					disabled={pending}
					focusableWhenDisabled
				>
					保存设置
				</Button>
			</div>
		</form>
	);
}
