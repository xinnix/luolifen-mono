import { useUserStore } from "./user";
import { useDictStore } from "./dict";
import { useBrandStore } from "./brand";

export function useStore() {
	return {
		user: useUserStore(),
		dict: useDictStore(),
		brand: useBrandStore(),
	};
}
