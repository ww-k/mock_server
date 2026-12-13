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
	/** Stores the binding and the active case; rejects to keep the dialog open. */
	onSave: (
		routeId: string,
		boundCaseIds: string[],
		activeCaseId: string | null,
	) => Promise<void>;
}) {
	if (!route) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog" initialFocus=".dialog-save">
				<DialogTitle>设置接口用例</DialogTitle>
				<BindingForm route={route} cases={cases} onSave={onSave} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function BindingForm({
	route,
	cases,
	onSave,
}: {
	route: IEntityRoute;
	cases: IBoundCase[];
	onSave: (
		routeId: string,
		boundCaseIds: string[],
		activeCaseId: string | null,
	) => Promise<void>;
}) {
	const [boundIds, setBoundIds] = useState<string[]>(() =>
		cases
			.filter((item) => item.routeIds.includes(route.id))
			.map((item) => item.id),
	);
	const [activeCaseId, setActiveCaseId] = useState<string | null>(
		route.activeCaseId ?? null,
	);
	const { pending, error, submit } = useActionState();
	const toggle = (caseId: string, checked: boolean) =>
		setBoundIds((ids) => {
			const next = checked
				? [...ids, caseId]
				: ids.filter((id) => id !== caseId);
			// The active case has to stay bound, so unbinding it clears it.
			if (!checked && activeCaseId === caseId) setActiveCaseId(null);
			return next;
		});
	const save = () => {
		if (pending) return;
		return submit(() =>
			onSave(
				route.id,
				boundIds,
				activeCaseId && boundIds.includes(activeCaseId) ? activeCaseId : null,
			),
		);
	};
	return (
		<form
			className="dialog-form"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<div className="form-field">
				<span>绑定用例</span>
				{cases.length === 0 ? (
					<span className="muted">暂无用例，请先在「Mock 用例」中创建</span>
				) : (
					<ul className="case-options">
						{cases.map((item) => {
							const inputId = `route-case-${item.id}`;
							const bound = boundIds.includes(item.id);
							return (
								<li key={item.id}>
									<label htmlFor={inputId} className="case-option">
										<input
											id={inputId}
											type="checkbox"
											checked={bound}
											onChange={(event) =>
												toggle(item.id, event.target.checked)
											}
										/>
										<span className="case-option-name">{item.name}</span>
										<code className="method">{item.responseStatus}</code>
									</label>
									{bound && (
										<label className="case-option-active">
											<input
												type="radio"
												name="active-case"
												checked={activeCaseId === item.id}
												onChange={() => setActiveCaseId(item.id)}
											/>
											启用
										</label>
									)}
								</li>
							);
						})}
					</ul>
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
