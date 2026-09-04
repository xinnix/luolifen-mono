import { useUserStore } from "./user";
import { useDictStore } from "./dict";
import { useBrandStore } from "./brand";
import { useModeStore } from "./mode";

export function useStore() {
	return {
		user: useUserStore(),
		dict: useDictStore(),
		brand: useBrandStore(),
		mode: useModeStore(),
	};
}
