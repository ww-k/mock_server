import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";

import type { IEntityService } from "../mock-data";

export function AddServiceDialog({
	onAdd,
}: {
	onAdd: (service: IEntityService) => void;
}) {
	const [name, setName] = useState("");
	const [code, setCode] = useState("");
	const [baseUrl, setBaseUrl] = useState("");
	return (
		<Dialog>
			<DialogTrigger className="primary-button">＋ 新增服务</DialogTrigger>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>新增代理服务</DialogTitle>
				<DialogDescription>
					添加一个依赖服务并设置它的上游 Base URL。
				</DialogDescription>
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
					<DialogClose className="secondary-button">取消</DialogClose>
					<DialogClose
						className="primary-button"
						onClick={() => {
							if (name && code && baseUrl)
								onAdd({ id: code, name, code, baseUrl });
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
