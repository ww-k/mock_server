import { Button } from "@ui-sdk/react/button";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemIndicator,
	ComboboxLabel,
	ComboboxList,
} from "@ui-sdk/react/combobox";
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

import type { IEntityCase, IEntityRoute } from "../mock-data";

type RouteDialogProps = {
	route: IEntityCase | null;
	routes?: IEntityRoute[];
	onClose: () => void;
	onSave: (route: IEntityCase) => void;
};

export function RouteDialog({
	route,
	routes = [],
	onClose,
	onSave,
}: RouteDialogProps) {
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
	const routeLabel = (value: string) =>
		routes.find((item) => item.id === value)?.name ?? value;
	return (
		<div className="dialog-form">
			<div className="form-field">
				<Combobox
					multiple
					value={draft.routeIds}
					onValueChange={updateBindings}
					itemToLabel={routeLabel}
				>
					<ComboboxLabel>绑定接口（可选，可多选）</ComboboxLabel>
					<ComboboxInput aria-label="绑定接口" placeholder="搜索并选择接口" />
					<ComboboxContent>
						<ComboboxEmpty>没有匹配的接口</ComboboxEmpty>
						<ComboboxList>
							{routes.map((item) => (
								<ComboboxItem
									key={item.id}
									value={item.id}
									label={`${item.name}（${item.method} ${item.path}）`}
								>
									{item.name}（{item.method} {item.path}）
									<ComboboxItemIndicator />
								</ComboboxItem>
							))}
						</ComboboxList>
					</ComboboxContent>
				</Combobox>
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
				<DialogClose className="secondary-button">取消</DialogClose>
				<Button className="primary-button" onClick={() => onSave(draft)}>
					保存配置
				</Button>
			</div>
		</div>
	);
}
