import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemIndicator,
	ComboboxList,
} from "@ui-sdk/react/combobox";

import type { IEntityCase } from "../mock-data";

export function CasePicker({
	cases,
	value,
	onValueChange,
	ariaLabel,
	disabled = false,
}: {
	cases: IEntityCase[];
	ariaLabel: string;
	value: string | null;
	onValueChange: (value: string | null) => void;
	disabled?: boolean;
}) {
	return (
		<Combobox
			value={value}
			onValueChange={onValueChange}
			itemToLabel={(caseId) =>
				cases.find((mockCase) => mockCase.id === caseId)?.name ?? ""
			}
			disabled={disabled}
		>
			<ComboboxInput aria-label={ariaLabel} placeholder="搜索并选择用例" />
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
	);
}
