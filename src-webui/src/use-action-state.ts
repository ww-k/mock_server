import { useState } from "react";

import { errorMessage } from "./use-mock-data";

/**
 * Pending and error state for a dialog's save button. The save handler
 * awaits `run`; a rejection keeps the dialog open and shows the message.
 */
export function useActionState() {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const submit = async (run: () => Promise<unknown>) => {
		setPending(true);
		setError(null);
		try {
			await run();
		} catch (error) {
			setError(errorMessage(error));
		} finally {
			setPending(false);
		}
	};
	return { pending, error, submit };
}
