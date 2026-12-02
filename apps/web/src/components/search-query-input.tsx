import { ArrowRightIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { InputGroup, Input } from "@ui-sdk/react/input";
import { type FormEvent } from "react";
import { Button } from "@/components/button";
import { cn } from "@/lib/utils";

type Props = {
	autoFocus?: boolean;
	onChange: (value: string) => void;
	onSubmit?: () => void;
	value: string;
};

export default function SearchQueryInput({
	autoFocus,
	onChange,
	onSubmit,
	value,
}: Props) {
	function handleQuerySubmit(e: FormEvent) {
		e.preventDefault();
		e.stopPropagation();
		onSubmit?.();
	}

	return (
		<form onSubmit={handleQuerySubmit}>
			<InputGroup
				className={cn(
					"h-8 w-full rounded-md border border-transparent bg-input/60 pr-1 pl-3 outline-none",
					"focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25",
					"disabled:cursor-not-allowed disabled:opacity-50",
				)}
			>
				<MagnifyingGlassIcon
					aria-hidden="true"
					className="size-4 shrink-0 text-muted-foreground"
				/>
				<Input
					autoFocus={autoFocus}
					className="text-base placeholder:text-muted-foreground/70 md:text-sm"
					onChange={(e) => onChange(e.target.value)}
					placeholder="Search for a title…"
					value={value}
				/>
				<Button
					aria-label="Search"
					className="text-muted-foreground hover:bg-foreground/10 hover:text-foreground dark:hover:bg-foreground/10"
					disabled={!value}
					size="icon-sm"
					type="submit"
					variant="ghost"
				>
					<ArrowRightIcon />
				</Button>
			</InputGroup>
		</form>
	);
}
