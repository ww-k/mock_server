import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxGroup,
	ComboboxGroupLabel,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemIndicator,
	ComboboxList,
	ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { ChevronDown } from "lucide-react";

import type { IBoundCase } from "../types";

export function CasePicker({
	cases,
	groups,
	value,
	onValueChange,
	ariaLabel,
	disabled = false,
}: {
	cases: IBoundCase[];
	/**
	 * Named subsets listed before the rest of `cases`. A case may be in more
	 * than one group and is still available when it is in none.
	 */
	groups?: { label: string; cases: IBoundCase[] }[];
	ariaLabel: string;
	value: string | null;
	onValueChange: (value: string | null) => void;
	disabled?: boolean;
}) {
	// An empty group would still render its label, so leave it out entirely.
	const shownGroups = groups?.filter((group) => group.cases.length > 0);
	const quick = new Set(groups?.flatMap((group) => group.cases));
	return (
		<Combobox
			value={value}
			onValueChange={onValueChange}
			itemToLabel={(caseId) =>
				cases.find((mockCase) => mockCase.id === caseId)?.name ?? ""
			}
			disabled={disabled}
		>
			<div data-slot="row">
				<ComboboxInput aria-label={ariaLabel} placeholder="搜索并选择用例" />
				<ComboboxTrigger aria-label="显示用例列表">
					<ChevronDown aria-hidden="true" />
				</ComboboxTrigger>
			</div>
			<ComboboxContent>
				<ComboboxEmpty>该接口暂无匹配用例</ComboboxEmpty>
				<ComboboxList>
					{shownGroups?.map((group) => (
						<ComboboxGroup key={group.label}>
							<ComboboxGroupLabel>{group.label}</ComboboxGroupLabel>
							{group.cases.map((mockCase) => (
								<CaseOption key={mockCase.id} mockCase={mockCase} />
							))}
						</ComboboxGroup>
					))}
					{cases
						.filter((mockCase) => !quick.has(mockCase))
						.map((mockCase) => (
							<CaseOption key={mockCase.id} mockCase={mockCase} />
						))}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}

function CaseOption({ mockCase }: { mockCase: IBoundCase }) {
	return (
		<ComboboxItem value={mockCase.id} label={mockCase.name}>
			{mockCase.name}（{mockCase.responseStatus}）
			<ComboboxItemIndicator />
		</ComboboxItem>
	);
}
