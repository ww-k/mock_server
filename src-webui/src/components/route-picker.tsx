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

import type { IEntityRoute } from "../mock-data";

export function RoutePicker({
	routes,
	value,
	onValueChange,
}: {
	routes: IEntityRoute[];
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
			<ComboboxLabel>绑定接口</ComboboxLabel>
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
	);
}
