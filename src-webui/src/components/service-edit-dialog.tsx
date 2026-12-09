import {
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

import type { IEntityService } from "../mock-data";

export function ServiceEditDialog({
	onAdd,
	service,
	triggerLabel = "新增服务",
	onClose,
}: {
	onAdd: (service: IEntityService) => void;
	service?: IEntityService;
	triggerLabel?: string;
	onClose?: () => void;
}) {
	const [name, setName] = useState(service?.name ?? "");
	const [code, setCode] = useState(service?.code ?? "");
	const [baseUrl, setBaseUrl] = useState(service?.baseUrl ?? "");
	return (
		<Dialog
			open={service ? true : undefined}
			onOpenChange={(open) => service && !open && onClose?.()}
		>
			{!service && (
				<DialogTrigger className="primary-button">
					<Plus className="button-icon" aria-hidden="true" />
					{triggerLabel}
				</DialogTrigger>
			)}
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>{service ? "编辑代理服务" : "新增代理服务"}</DialogTitle>
				<div className="dialog-form">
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
				</div>
				<div className="dialog-actions">
					<DialogClose>取消</DialogClose>
					<DialogClose
						className="primary-button"
						onClick={() => {
							if (name && code && baseUrl)
								onAdd({ id: service?.id ?? code, name, code, baseUrl });
						}}
					>
						保存服务
					</DialogClose>
				</div>
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}
