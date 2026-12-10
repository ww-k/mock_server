import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemIndicator,
	ComboboxList,
} from "@ui-sdk/react/combobox";

import type { IEntityRoute } from "../mock-data";

export function RoutePicker({
	routes,
	value,
	onValueChange,
	ariaLabel,
}: {
	routes: IEntityRoute[];
	ariaLabel: string;
	value: string[];
	onValueChange: (value: string[]) => void;
}) {
	return (
		<Combobox
			multiple
			value={value}
			onValueChange={onValueChange}
			itemToLabel={(routeId) =>
				routes.find((route) => route.id === routeId)?.name ?? ""
			}
		>
			<ComboboxInput aria-label={ariaLabel} placeholder="搜索并选择接口" />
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
	);
}
