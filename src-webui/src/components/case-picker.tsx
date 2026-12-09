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
import type { IEntityCase } from "../mock-data";

export function CasePicker({
	cases,
	value,
	onValueChange,
	disabled = false,
}: {
	cases: IEntityCase[];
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
	);
}
