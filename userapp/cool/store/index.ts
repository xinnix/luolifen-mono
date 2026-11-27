import { useUserStore } from "./user";
import { useDictStore } from "./dict";
import { useBrandStore } from "./brand";
import { useModeStore } from "./mode";
import { useThemeStore } from "./theme";

export function useStore() {
	return {
		user: useUserStore(),
		dict: useDictStore(),
		brand: useBrandStore(),
		mode: useModeStore(),
		theme: useThemeStore(),
	};
}
