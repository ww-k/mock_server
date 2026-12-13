import {
	Combobox,
	ComboboxChip,
	ComboboxChipRemove,
	ComboboxChips,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemIndicator,
	ComboboxList,
	ComboboxTrigger,
	ComboboxValue,
} from "@ui-sdk/react/combobox";
import { ChevronDown, X } from "lucide-react";

import type { IEntityRoute } from "../types";

type PickerProps = {
	routes: IEntityRoute[];
	ariaLabel: string;
};

/** Picks one route; its name shows in the input. */
export function RoutePicker({
	routes,
	value,
	onValueChange,
	ariaLabel,
}: PickerProps & {
	value: string | null;
	onValueChange: (routeId: string | null) => void;
}) {
	return (
		<Combobox
			value={value}
			onValueChange={onValueChange}
			itemToLabel={(routeId) => routeName(routes, routeId)}
		>
			<div data-slot="row">
				<ComboboxInput aria-label={ariaLabel} placeholder="搜索并选择接口" />
				<ComboboxTrigger aria-label="显示接口列表">
					<ChevronDown aria-hidden="true" />
				</ComboboxTrigger>
			</div>
			<RouteOptions routes={routes} />
		</Combobox>
	);
}

/** Picks several routes; each selection shows as a removable chip. */
export function MultiRoutePicker({
	routes,
	value,
	onValueChange,
	ariaLabel,
}: PickerProps & {
	value: string[];
	onValueChange: (routeIds: string[]) => void;
}) {
	return (
		<Combobox
			multiple
			value={value}
			onValueChange={onValueChange}
			itemToLabel={(routeId) => routeName(routes, routeId)}
		>
			{/* The chips container is the field: it wraps the selected chips, the
			    input and the trigger inside one border. */}
			<ComboboxChips className="route-picker">
				{/* Multiple mode shows its selection only through these chips. */}
				<ComboboxValue>
					{(state) =>
						(state.value as string[]).map((routeId, index) => (
							<ComboboxChip key={routeId} value={routeId}>
								{state.labels[index]}
								<ComboboxChipRemove aria-label={`移除 ${state.labels[index]}`}>
									<X aria-hidden="true" />
								</ComboboxChipRemove>
							</ComboboxChip>
						))
					}
				</ComboboxValue>
				<ComboboxInput aria-label={ariaLabel} placeholder="搜索并选择接口" />
				<ComboboxTrigger aria-label="显示接口列表">
					<ChevronDown aria-hidden="true" />
				</ComboboxTrigger>
			</ComboboxChips>
			<RouteOptions routes={routes} />
		</Combobox>
	);
}

const routeName = (routes: IEntityRoute[], routeId: string) =>
	routes.find((route) => route.id === routeId)?.name ?? "";

function RouteOptions({ routes }: { routes: IEntityRoute[] }) {
	return (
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
	);
}
