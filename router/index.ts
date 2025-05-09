import { router, useStore } from "/@/cool";

const ignoreToken = [
	"/pages/index/home",
	"/pages/index/website",
	"/pages/index/admin",
	"/pages/index/my",
	"/pages/user/login",
	"/pages/user/captcha",
	"/pages/user/doc",
];

router.beforeEach((to, next) => {
	const { user } = useStore();
	console.log("beforeEach");
	console.log(to.path);
	console.log(user.token);

	if (ignoreToken.includes(to.path) || to.path.startsWith("/pages/demo")) {
		next();
	} else {
		if (user.token) {
			next();
		} else {
			router.login();
		}
	}
});
