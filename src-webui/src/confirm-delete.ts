import { confirm } from "@ui-sdk/react/alert-dialog";

/**
 * Asks before a destructive action. The shared `confirm()` defaults its
 * buttons to English, so both labels are set here.
 */
export function confirmDelete({
	title,
	description,
}: {
	title: string;
	description: string;
}) {
	return confirm({
		title,
		description,
		confirmLabel: "删除",
		cancelLabel: "取消",
	});
}
