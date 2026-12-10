import {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";

import { CasePicker } from "./case-picker";

import type { IEntityCase, IEntityRoute } from "../mock-data";

export function RouteSetCaseDialog({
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
				用例
				<CasePicker
					ariaLabel="用例"
					cases={routeCases}
					value={route.activeCaseId ?? null}
					onValueChange={onApply}
				/>
				<div className="dialog-actions">
					<DialogClose>取消</DialogClose>
					<DialogClose className="primary-button">保存设置</DialogClose>
				</div>
				<DialogClose className="dialog-close" aria-label="关闭">
					×
				</DialogClose>
			</DialogContent>
		</Dialog>
	);
}
