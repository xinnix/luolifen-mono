import { useUserStore } from "./user";
import { useDictStore } from "./dict";
import { useAccountStore } from "./account";

export function useStore() {
	return {
		user: useUserStore(),
		dict: useDictStore(),
		account: useAccountStore(),
	};
}
