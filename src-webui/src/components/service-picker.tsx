import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select";

import type { IEntityService } from "../mock-data";

export function ServicePicker({
	services,
	value,
	onValueChange,
}: {
	services: IEntityService[];
	value: string | null;
	onValueChange: (value: string | null) => void;
}) {
	return (
		<Select value={value} onValueChange={onValueChange}>
			<SelectTrigger aria-label="所属服务">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{services.map((service) => (
					<SelectItem key={service.id} value={service.id}>
						{service.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
