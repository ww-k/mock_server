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

import { useActionState } from "../use-action-state";

import type { IEntityScenario } from "../types";

export function ScenarioEditorDialog({
	scenario,
	onClose,
	onSave,
}: {
	scenario: IEntityScenario | null;
	onClose: () => void;
	onSave: (scenario: { name: string; description: string }) => Promise<void>;
}) {
	if (!scenario) return null;
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>
					{scenario.id === "new" ? "新增业务场景" : "编辑业务场景"}
				</DialogTitle>
				<ScenarioForm scenario={scenario} onSave={onSave} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function ScenarioForm({
	scenario,
	onSave,
}: {
	scenario: IEntityScenario;
	onSave: (scenario: { name: string; description: string }) => Promise<void>;
}) {
	const [draft, setDraft] = useState(scenario);
	const { pending, error, submit } = useActionState();
	return (
		<div className="dialog-form">
			<div className="form-field">
				场景名称
				<Input
					aria-label="场景名称"
					value={draft.name}
					onValueChange={(name) => setDraft({ ...draft, name })}
					placeholder="例如：下单成功流程"
				/>
			</div>
			<div className="form-field">
				场景描述
				<Textarea
					aria-label="场景描述"
					value={draft.description}
					onValueChange={(description) => setDraft({ ...draft, description })}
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
					className="primary-button"
					disabled={pending || !draft.name.trim()}
					onClick={() =>
						submit(() =>
							onSave({
								name: draft.name.trim(),
								description: draft.description,
							}),
						)
					}
				>
					保存场景
				</Button>
			</div>
		</div>
	);
}
