import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useTheme } from "better-themes";
import { Button } from "@/components/button";

export function ThemeModeToggle() {
	const { theme, setTheme } = useTheme();

	const toggleTheme = () => {
		setTheme(theme === "light" ? "dark" : "light");
	};

	return (
		<Button
			aria-label="Toggle theme"
			onClick={toggleTheme}
			size="icon"
			variant="outline"
		>
			<SunIcon className="size-4 dark:hidden" aria-hidden="true" />
			<MoonIcon
				className="absolute hidden size-4 dark:block"
				aria-hidden="true"
			/>
		</Button>
	);
}
