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
import { useState } from "react";

import type { IEntityCase, IEntityRoute } from "../mock-data";

export function CasePickerDialog({
	route,
	cases,
	onClose,
	onApply,
}: {
	route: IEntityRoute | null;
	cases: IEntityCase[];
	onClose: () => void;
	onApply: (caseId: string | null) => void;
}) {
	if (!route) return null;
	const routeCases = cases.filter((item) =>
		(item.routeIds ?? [item.routeId]).includes(route.id),
	);
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogBackdrop />
			<DialogContent className="edit-dialog">
				<DialogTitle>设置接口用例</DialogTitle>
				<CasePicker route={route} cases={routeCases} onApply={onApply} />
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}

function CasePicker({
	route,
	cases,
	onApply,
}: {
	route: IEntityRoute;
	cases: IEntityCase[];
	onApply: (caseId: string | null) => void;
}) {
	const [selected, setSelected] = useState<string | null>(
		route.activeCaseId ?? null,
	);
	const labelFor = (value: string | null) =>
		cases.find((item) => item.id === value)?.name ?? "";
	return (
		<div className="dialog-form">
			<div className="form-field">
				<Combobox
					value={selected}
					onValueChange={setSelected}
					itemToLabel={labelFor}
				>
					<ComboboxLabel>Mock 用例</ComboboxLabel>
					<ComboboxInput aria-label="Mock 用例" placeholder="搜索并选择用例" />
					<ComboboxContent>
						<ComboboxEmpty>该接口暂无匹配用例</ComboboxEmpty>
						<ComboboxList>
							{cases.map((mockCase) => (
								<ComboboxItem
									key={mockCase.id}
									value={mockCase.id}
									label={mockCase.name}
								>
									{mockCase.name}（{mockCase.responseStatus}）
									<ComboboxItemIndicator />
								</ComboboxItem>
							))}
						</ComboboxList>
					</ComboboxContent>
				</Combobox>
			</div>
			<div className="dialog-actions">
				<DialogClose className="secondary-button">取消</DialogClose>
				<Button className="primary-button" onClick={() => onApply(selected)}>
					保存设置
				</Button>
			</div>
		</div>
	);
}
