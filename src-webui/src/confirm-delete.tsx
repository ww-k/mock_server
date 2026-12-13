import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	createConfirm,
} from "@ui-sdk/react/alert-dialog";
import { createContext, type ReactNode, useContext, useState } from "react";

type DeleteQuestion = { title: string; description: string };
type ConfirmDelete = (question: DeleteQuestion) => Promise<boolean>;

const ConfirmDeleteContext = createContext<ConfirmDelete | null>(null);

/**
 * Renders the delete confirmation and provides `confirmDelete()` to the tree.
 * The shared `confirm()` renders unstyled, left-aligned buttons, so the dialog
 * is rendered here to match the other dialogs (`.edit-dialog` + `.dialog-actions`).
 */
export function ConfirmDeleteProvider({ children }: { children: ReactNode }) {
	const [confirm] = useState(() => createConfirm<DeleteQuestion>());
	return (
		<ConfirmDeleteContext.Provider value={confirm}>
			{children}
			<AlertDialog controller={confirm.controller}>
				<AlertDialogBackdrop />
				<AlertDialogContent<DeleteQuestion> className="edit-dialog">
					{(state) => (
						<>
							<AlertDialogTitle>{state.payload?.title}</AlertDialogTitle>
							<AlertDialogDescription>
								{state.payload?.description}
							</AlertDialogDescription>
							<div className="dialog-actions">
								<AlertDialogClose>取消</AlertDialogClose>
								<AlertDialogClose className="danger-button" value="confirm">
									删除
								</AlertDialogClose>
							</div>
						</>
					)}
				</AlertDialogContent>
			</AlertDialog>
		</ConfirmDeleteContext.Provider>
	);
}

/** Asks before a destructive action; resolves `true` when "删除" is chosen. */
export function useConfirmDelete(): ConfirmDelete {
	const confirm = useContext(ConfirmDeleteContext);
	if (!confirm)
		throw new Error(
			"useConfirmDelete() must be used within <ConfirmDeleteProvider>.",
		);
	return confirm;
}
