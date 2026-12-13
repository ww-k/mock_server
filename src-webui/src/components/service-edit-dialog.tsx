import { Button } from "@ui-sdk/react/button";
import {
	createDialogController,
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Input } from "@ui-sdk/react/input";
import { Plus } from "lucide-react";
import { useState } from "react";

import { useActionState } from "../use-action-state";

import type { IEntityService } from "../types";

export type ServiceFields = { name: string; code: string; baseUrl: string };

export function ServiceEditDialog({
	service,
	triggerLabel = "新增服务",
	onClose,
	onSave,
}: {
	/** When set the dialog is controlled and opens for an existing service. */
	service?: IEntityService;
	triggerLabel?: string;
	onClose?: () => void;
	/** Resolves once the service is stored; a rejection keeps the dialog open. */
	onSave: (service: ServiceFields) => Promise<void>;
}) {
	// One controller drives both modes, so the save button can close the
	// dialog whether a trigger or a parent opened it.
	const [controller] = useState(createDialogController);
	const [name, setName] = useState(service?.name ?? "");
	const [code, setCode] = useState(service?.code ?? "");
	const [baseUrl, setBaseUrl] = useState(service?.baseUrl ?? "");
	const { pending, error, submit } = useActionState();
	const canSave =
		!pending &&
		name.trim() !== "" &&
		code.trim() !== "" &&
		baseUrl.trim() !== "";
	const save = () => {
		if (!canSave) return;
		return submit(async () => {
			await onSave({
				name: name.trim(),
				code: code.trim(),
				baseUrl: baseUrl.trim(),
			});
			controller.close();
		});
	};
	return (
		<Dialog
			controller={controller}
			open={service ? true : undefined}
			onOpenChange={(open) => {
				if (!open) onClose?.();
			}}
		>
			{!service && (
				<DialogTrigger className="primary-button">
					<Plus className="button-icon" aria-hidden="true" />
					{triggerLabel}
				</DialogTrigger>
			)}
			<DialogBackdrop />
			<DialogContent className="edit-dialog" initialFocus=".dialog-save">
				<DialogTitle>{service ? "编辑代理服务" : "新增代理服务"}</DialogTitle>
				<form
					className="dialog-form"
					onSubmit={(event) => {
						event.preventDefault();
						void save();
					}}
				>
					<div className="form-field">
						服务名称
						<Input
							aria-label="服务名称"
							value={name}
							onValueChange={setName}
							placeholder="例如：订单系统"
						/>
					</div>
					<div className="form-field">
						服务代码
						<Input
							aria-label="服务代码"
							value={code}
							onValueChange={setCode}
							placeholder="order"
						/>
					</div>
					<div className="form-field">
						上游 Base URL
						<Input
							aria-label="上游 Base URL"
							value={baseUrl}
							onValueChange={setBaseUrl}
							placeholder="https://order.example.com"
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
							保存服务
						</Button>
					</div>
				</form>
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}
