declare namespace Eps {
	interface BrandBrandEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface BrandConfEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface CouponCouponEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface DealerDealerEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface DemoGoodsEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ConfConfEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface GoodsGoodsEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface GoodsShoppingCartEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventoryReturnRecordsEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventoryStockEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface InventoryTransferEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodeCodeEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodePackLogEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ItemCodeVerifyFlowEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface MsgMsgEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface NewsNewsEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface OrderOrderEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface PosterPosterEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ProductPointEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ProductProductEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface ProductTagEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface StaffStaffEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserAccountEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserAccountRecordEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserAddressEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserCouponEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserExpertEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserInfoEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	interface UserGuidePerformanceRecordEntity {
		/**
		 * 任意键值
		 */
		[key: string]: any;
	}

	type json = any;

	interface BaseComm {
		/**
		 * uploadMode
		 */
		uploadMode(data?: any): Promise<any>;

		/**
		 * upload
		 */
		upload(data?: any): Promise<any>;

		/**
		 * param
		 */
		param(data?: any): Promise<any>;

		/**
		 * eps
		 */
		eps(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { uploadMode: string; upload: string; param: string; eps: string };

		/**
		 * 权限状态
		 */
		_permission: { uploadMode: boolean; upload: boolean; param: boolean; eps: boolean };

		request: Service["request"];
	}

	interface BaseUser {
		/**
		 * getAdminInfo
		 */
		getAdminInfo(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { getAdminInfo: string };

		/**
		 * 权限状态
		 */
		_permission: { getAdminInfo: boolean };

		request: Service["request"];
	}

	interface BrandBrand {
		/**
		 * findByCodePrefix
		 */
		findByCodePrefix(data?: any): Promise<any>;

		/**
		 * findByAppId
		 */
		findByAppId(data?: any): Promise<any>;

		/**
		 * findByCode
		 */
		findByCode(data?: any): Promise<any>;

		/**
		 * logoList
		 */
		logoList(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<BrandBrandEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<BrandBrandEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BrandBrandEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			findByCodePrefix: string;
			findByAppId: string;
			findByCode: string;
			logoList: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			findByCodePrefix: boolean;
			findByAppId: boolean;
			findByCode: boolean;
			logoList: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface BrandConf {
		/**
		 * list
		 */
		list(data?: any): Promise<BrandConfEntity[]>;

		/**
		 * info
		 */
		info(data?: any): Promise<BrandConfEntity>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: BrandConfEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { list: string; info: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { list: boolean; info: boolean; page: boolean };

		request: Service["request"];
	}

	interface CouponCoupon {
		/**
		 * verify
		 */
		verify(data?: any): Promise<any>;

		/**
		 * my
		 */
		my(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { verify: string; my: string };

		/**
		 * 权限状态
		 */
		_permission: { verify: boolean; my: boolean };

		request: Service["request"];
	}

	interface DealerDealer {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<DealerDealerEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<DealerDealerEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DealerDealerEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OpenDemoCache {
		/**
		 * set
		 */
		set(data?: any): Promise<any>;

		/**
		 * get
		 */
		get(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { set: string; get: string };

		/**
		 * 权限状态
		 */
		_permission: { set: boolean; get: boolean };

		request: Service["request"];
	}

	interface OpenDemoEvent {
		/**
		 * global
		 */
		global(data?: any): Promise<any>;

		/**
		 * comm
		 */
		comm(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { global: string; comm: string };

		/**
		 * 权限状态
		 */
		_permission: { global: boolean; comm: boolean };

		request: Service["request"];
	}

	interface OpenDemoGoods {
		/**
		 * entityPage
		 */
		entityPage(data?: any): Promise<any>;

		/**
		 * sqlPage
		 */
		sqlPage(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<DemoGoodsEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<DemoGoodsEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DemoGoodsEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			entityPage: string;
			sqlPage: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			entityPage: boolean;
			sqlPage: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OpenDemoI18n {
		/**
		 * en
		 */
		en(data?: any): Promise<any>;

		/**
		 * tw
		 */
		tw(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { en: string; tw: string };

		/**
		 * 权限状态
		 */
		_permission: { en: boolean; tw: boolean };

		request: Service["request"];
	}

	interface OpenDemoPlugin {
		/**
		 * invoke
		 */
		invoke(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { invoke: string };

		/**
		 * 权限状态
		 */
		_permission: { invoke: boolean };

		request: Service["request"];
	}

	interface OpenDemoQueue {
		/**
		 * addGetter
		 */
		addGetter(data?: any): Promise<any>;

		/**
		 * getter
		 */
		getter(data?: any): Promise<any>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { addGetter: string; getter: string; add: string };

		/**
		 * 权限状态
		 */
		_permission: { addGetter: boolean; getter: boolean; add: boolean };

		request: Service["request"];
	}

	interface OpenDemoRpc {
		/**
		 * transaction
		 */
		transaction(data?: any): Promise<any>;

		/**
		 * event
		 */
		event(data?: any): Promise<any>;

		/**
		 * call
		 */
		call(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { transaction: string; event: string; call: string };

		/**
		 * 权限状态
		 */
		_permission: { transaction: boolean; event: boolean; call: boolean };

		request: Service["request"];
	}

	interface OpenDemoSse {
		/**
		 * call
		 */
		call(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { call: string };

		/**
		 * 权限状态
		 */
		_permission: { call: boolean };

		request: Service["request"];
	}

	interface OpenDemoTenant {
		/**
		 * 权限标识
		 */
		permission: {};

		/**
		 * 权限状态
		 */
		_permission: {};

		request: Service["request"];
	}

	interface OpenDemoTransaction {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<DemoGoodsEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<DemoGoodsEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: DemoGoodsEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OpenItemcodeKit {
		/**
		 * bind
		 */
		bind(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { bind: string };

		/**
		 * 权限状态
		 */
		_permission: { bind: boolean };

		request: Service["request"];
	}

	interface OpenItemcodePacklog {
		/**
		 * bind
		 */
		bind(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { bind: string };

		/**
		 * 权限状态
		 */
		_permission: { bind: boolean };

		request: Service["request"];
	}

	interface OpenMallCode {
		/**
		 * inspect
		 */
		inspect(data?: any): Promise<any>;

		/**
		 * verify
		 */
		verify(data?: any): Promise<any>;

		/**
		 * claim
		 */
		claim(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { inspect: string; verify: string; claim: string };

		/**
		 * 权限状态
		 */
		_permission: { inspect: boolean; verify: boolean; claim: boolean };

		request: Service["request"];
	}

	interface OpenMallDict {
		/**
		 * products
		 */
		products(data?: any): Promise<any>;

		/**
		 * dealers
		 */
		dealers(data?: any): Promise<any>;

		/**
		 * experts
		 */
		experts(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { products: string; dealers: string; experts: string };

		/**
		 * 权限状态
		 */
		_permission: { products: boolean; dealers: boolean; experts: boolean };

		request: Service["request"];
	}

	interface OpenMallQuery {
		/**
		 * performance
		 */
		performance(data?: any): Promise<any>;

		/**
		 * inventory
		 */
		inventory(data?: any): Promise<any>;

		/**
		 * transfers
		 */
		transfers(data?: any): Promise<any>;

		/**
		 * overview
		 */
		overview(data?: any): Promise<any>;

		/**
		 * products
		 */
		products(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			performance: string;
			inventory: string;
			transfers: string;
			overview: string;
			products: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			performance: boolean;
			inventory: boolean;
			transfers: boolean;
			overview: boolean;
			products: boolean;
		};

		request: Service["request"];
	}

	interface DictInfo {
		/**
		 * types
		 */
		types(data?: any): Promise<any>;

		/**
		 * data
		 */
		data(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { types: string; data: string };

		/**
		 * 权限状态
		 */
		_permission: { types: boolean; data: boolean };

		request: Service["request"];
	}

	interface GlobalConfConf {
		/**
		 * list
		 */
		list(data?: any): Promise<ConfConfEntity[]>;

		/**
		 * 权限标识
		 */
		permission: { list: string };

		/**
		 * 权限状态
		 */
		_permission: { list: boolean };

		request: Service["request"];
	}

	interface GoodsGoods {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<GoodsGoodsEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<GoodsGoodsEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: GoodsGoodsEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface GoodsShoppingCart {
		/**
		 * getCartListByBrand
		 */
		getCartListByBrand(data?: any): Promise<any>;

		/**
		 * deleteCartItems
		 */
		deleteCartItems(data?: any): Promise<any>;

		/**
		 * updateCartItem
		 */
		updateCartItem(data?: any): Promise<any>;

		/**
		 * getCartCount
		 */
		getCartCount(data?: any): Promise<any>;

		/**
		 * addToCart
		 */
		addToCart(data?: any): Promise<any>;

		/**
		 * clearCart
		 */
		clearCart(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<GoodsShoppingCartEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<GoodsShoppingCartEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: GoodsShoppingCartEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getCartListByBrand: string;
			deleteCartItems: string;
			updateCartItem: string;
			getCartCount: string;
			addToCart: string;
			clearCart: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getCartListByBrand: boolean;
			deleteCartItems: boolean;
			updateCartItem: boolean;
			getCartCount: boolean;
			addToCart: boolean;
			clearCart: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface InventoryReturn {
		/**
		 * getReturnInfo
		 */
		getReturnInfo(data?: any): Promise<any>;

		/**
		 * createReturn
		 */
		createReturn(data?: any): Promise<any>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryReturnRecordsEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: { getReturnInfo: string; createReturn: string; page: string };

		/**
		 * 权限状态
		 */
		_permission: { getReturnInfo: boolean; createReturn: boolean; page: boolean };

		request: Service["request"];
	}

	interface InventoryStock {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<InventoryStockEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<InventoryStockEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryStockEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface InventoryTransfer {
		/**
		 * quickReturnInbound
		 */
		quickReturnInbound(data?: any): Promise<any>;

		/**
		 * confirmTransfer
		 */
		confirmTransfer(data?: any): Promise<any>;

		/**
		 * reportException
		 */
		reportException(data?: any): Promise<any>;

		/**
		 * revokeOutBound
		 */
		revokeOutBound(data?: any): Promise<any>;

		/**
		 * getTraceInfo
		 */
		getTraceInfo(data?: any): Promise<any>;

		/**
		 * outBound
		 */
		outBound(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<InventoryTransferEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<InventoryTransferEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: InventoryTransferEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: {
			quickReturnInbound: string;
			confirmTransfer: string;
			reportException: string;
			revokeOutBound: string;
			getTraceInfo: string;
			outBound: string;
			info: string;
			list: string;
			page: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			quickReturnInbound: boolean;
			confirmTransfer: boolean;
			reportException: boolean;
			revokeOutBound: boolean;
			getTraceInfo: boolean;
			outBound: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeCode {
		/**
		 * getInfoByCode
		 */
		getInfoByCode(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<ItemCodeCodeEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<ItemCodeCodeEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodeCodeEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getInfoByCode: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getInfoByCode: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodePacklog {
		/**
		 * getInfoByBoxCode
		 */
		getInfoByBoxCode(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<ItemCodePackLogEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<ItemCodePackLogEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ItemCodePackLogEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getInfoByBoxCode: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getInfoByBoxCode: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ItemcodeVerify {
		/**
		 * verifyCode
		 */
		verifyCode(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { verifyCode: string };

		/**
		 * 权限状态
		 */
		_permission: { verifyCode: boolean };

		request: Service["request"];
	}

	interface MsgMsg {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<MsgMsgEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<MsgMsgEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: MsgMsgEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface NewsNews {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<NewsNewsEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<NewsNewsEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: NewsNewsEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface OrderOrder {
		/**
		 * unExchangeOrderCount
		 */
		unExchangeOrderCount(data?: any): Promise<any>;

		/**
		 * submitOrder
		 */
		submitOrder(data?: any): Promise<any>;

		/**
		 * verifyOrder
		 */
		verifyOrder(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<OrderOrderEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<OrderOrderEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: OrderOrderEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			unExchangeOrderCount: string;
			submitOrder: string;
			verifyOrder: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			unExchangeOrderCount: boolean;
			submitOrder: boolean;
			verifyOrder: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface PosterPoster {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<PosterPosterEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<PosterPosterEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: PosterPosterEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductPoint {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<ProductPointEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<ProductPointEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductPointEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductProduct {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<ProductProductEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<ProductProductEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductProductEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface ProductTag {
		/**
		 * getByIds
		 */
		getByIds(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<ProductTagEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<ProductTagEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: ProductTagEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			getByIds: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getByIds: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface StaffInfo {
		/**
		 * listBindAdmins
		 */
		listBindAdmins(data?: any): Promise<any>;

		/**
		 * updatePerson
		 */
		updatePerson(data?: any): Promise<any>;

		/**
		 * bindPhone
		 */
		bindPhone(data?: any): Promise<any>;

		/**
		 * bindAdmin
		 */
		bindAdmin(data?: any): Promise<any>;

		/**
		 * person
		 */
		person(data?: any): Promise<any>;

		/**
		 * logoff
		 */
		logoff(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			listBindAdmins: string;
			updatePerson: string;
			bindPhone: string;
			bindAdmin: string;
			person: string;
			logoff: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			listBindAdmins: boolean;
			updatePerson: boolean;
			bindPhone: boolean;
			bindAdmin: boolean;
			person: boolean;
			logoff: boolean;
		};

		request: Service["request"];
	}

	interface StaffLogin {
		/**
		 * refreshToken
		 */
		refreshToken(data?: any): Promise<any>;

		/**
		 * account
		 */
		account(data?: any): Promise<any>;

		/**
		 * mini
		 */
		mini(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { refreshToken: string; account: string; mini: string };

		/**
		 * 权限状态
		 */
		_permission: { refreshToken: boolean; account: boolean; mini: boolean };

		request: Service["request"];
	}

	interface StaffTicket {
		/**
		 * issue
		 */
		issue(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { issue: string };

		/**
		 * 权限状态
		 */
		_permission: { issue: boolean };

		request: Service["request"];
	}

	interface Swagger {
		/**
		 * json
		 */
		json(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { json: string };

		/**
		 * 权限状态
		 */
		_permission: { json: boolean };

		request: Service["request"];
	}

	interface UserAccount {
		/**
		 * getAccountInfoByUserId
		 */
		getAccountInfoByUserId(data?: any): Promise<any>;

		/**
		 * addSalerPointsByCode
		 */
		addSalerPointsByCode(data?: any): Promise<any>;

		/**
		 * addUserPointsByCode
		 */
		addUserPointsByCode(data?: any): Promise<any>;

		/**
		 * listByUserId
		 */
		listByUserId(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<UserAccountEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<UserAccountEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserAccountEntity[];
			[key: string]: any;
		}>;

		/**
		 * 权限标识
		 */
		permission: {
			getAccountInfoByUserId: string;
			addSalerPointsByCode: string;
			addUserPointsByCode: string;
			listByUserId: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			getAccountInfoByUserId: boolean;
			addSalerPointsByCode: boolean;
			addUserPointsByCode: boolean;
			listByUserId: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
		};

		request: Service["request"];
	}

	interface UserAccountRecord {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<UserAccountRecordEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<UserAccountRecordEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserAccountRecordEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserAddress {
		/**
		 * default
		 */
		default(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<UserAddressEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<UserAddressEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserAddressEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			default: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			default: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserComm {
		/**
		 * wxMpConfig
		 */
		wxMpConfig(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: { wxMpConfig: string };

		/**
		 * 权限状态
		 */
		_permission: { wxMpConfig: boolean };

		request: Service["request"];
	}

	interface UserCoupon {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<UserCouponEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<UserCouponEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserCouponEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserExpert {
		/**
		 * register
		 */
		register(data?: any): Promise<any>;

		/**
		 * dealer
		 */
		dealer(data?: any): Promise<any>;

		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<UserExpertEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<UserExpertEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserExpertEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			register: string;
			dealer: string;
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			register: boolean;
			dealer: boolean;
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	interface UserInfo {
		/**
		 * updatePassword
		 */
		updatePassword(data?: any): Promise<any>;

		/**
		 * bindMiniPhone
		 */
		bindMiniPhone(data?: any): Promise<any>;

		/**
		 * updatePerson
		 */
		updatePerson(data?: any): Promise<any>;

		/**
		 * person
		 */
		person(data?: any): Promise<any>;

		/**
		 * logoff
		 */
		logoff(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			updatePassword: string;
			bindMiniPhone: string;
			updatePerson: string;
			person: string;
			logoff: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			updatePassword: boolean;
			bindMiniPhone: boolean;
			updatePerson: boolean;
			person: boolean;
			logoff: boolean;
		};

		request: Service["request"];
	}

	interface UserLogin {
		/**
		 * refreshToken
		 */
		refreshToken(data?: any): Promise<any>;

		/**
		 * miniPhone
		 */
		miniPhone(data?: any): Promise<any>;

		/**
		 * uniPhone
		 */
		uniPhone(data?: any): Promise<any>;

		/**
		 * password
		 */
		password(data?: any): Promise<any>;

		/**
		 * captcha
		 */
		captcha(data?: any): Promise<any>;

		/**
		 * smsCode
		 */
		smsCode(data?: any): Promise<any>;

		/**
		 * phone
		 */
		phone(data?: any): Promise<any>;

		/**
		 * mini
		 */
		mini(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			refreshToken: string;
			miniPhone: string;
			uniPhone: string;
			password: string;
			captcha: string;
			smsCode: string;
			phone: string;
			mini: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			refreshToken: boolean;
			miniPhone: boolean;
			uniPhone: boolean;
			password: boolean;
			captcha: boolean;
			smsCode: boolean;
			phone: boolean;
			mini: boolean;
		};

		request: Service["request"];
	}

	interface UserPerformance {
		/**
		 * delete
		 */
		delete(data?: any): Promise<any>;

		/**
		 * update
		 */
		update(data?: any): Promise<any>;

		/**
		 * info
		 */
		info(data?: any): Promise<UserGuidePerformanceRecordEntity>;

		/**
		 * list
		 */
		list(data?: any): Promise<UserGuidePerformanceRecordEntity[]>;

		/**
		 * page
		 */
		page(data?: any): Promise<{
			pagination: { size: number; page: number; total: number; [key: string]: any };
			list: UserGuidePerformanceRecordEntity[];
			[key: string]: any;
		}>;

		/**
		 * add
		 */
		add(data?: any): Promise<any>;

		/**
		 * 权限标识
		 */
		permission: {
			delete: string;
			update: string;
			info: string;
			list: string;
			page: string;
			add: string;
		};

		/**
		 * 权限状态
		 */
		_permission: {
			delete: boolean;
			update: boolean;
			info: boolean;
			list: boolean;
			page: boolean;
			add: boolean;
		};

		request: Service["request"];
	}

	type Service = {
		/**
		 * 基础请求
		 */
		request(options?: {
			url: string;
			method?: "POST" | "GET" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS";
			data?: any;
			params?: any;
			headers?: {
				authorization?: string;
				[key: string]: any;
			};
			timeout?: number;
			proxy?: boolean;
			[key: string]: any;
		}): Promise<any>;

		base: { comm: BaseComm; user: BaseUser };
		brand: { brand: BrandBrand; conf: BrandConf };
		coupon: { coupon: CouponCoupon };
		dealer: { dealer: DealerDealer };
		open: {
			demo: {
				cache: OpenDemoCache;
				event: OpenDemoEvent;
				goods: OpenDemoGoods;
				i18n: OpenDemoI18n;
				plugin: OpenDemoPlugin;
				queue: OpenDemoQueue;
				rpc: OpenDemoRpc;
				sse: OpenDemoSse;
				tenant: OpenDemoTenant;
				transaction: OpenDemoTransaction;
			};
			itemcode: { kit: OpenItemcodeKit; packlog: OpenItemcodePacklog };
			mall: { code: OpenMallCode; dict: OpenMallDict; query: OpenMallQuery };
		};
		dict: { info: DictInfo };
		globalConf: { conf: GlobalConfConf };
		goods: { goods: GoodsGoods; shoppingCart: GoodsShoppingCart };
		inventory: { return: InventoryReturn; stock: InventoryStock; transfer: InventoryTransfer };
		itemcode: { code: ItemcodeCode; packlog: ItemcodePacklog; verify: ItemcodeVerify };
		msg: { msg: MsgMsg };
		news: { news: NewsNews };
		order: { order: OrderOrder };
		poster: { poster: PosterPoster };
		product: { point: ProductPoint; product: ProductProduct; tag: ProductTag };
		staff: { info: StaffInfo; login: StaffLogin; ticket: StaffTicket };
		swagger: Swagger;
		user: {
			account: UserAccount;
			accountRecord: UserAccountRecord;
			address: UserAddress;
			comm: UserComm;
			coupon: UserCoupon;
			expert: UserExpert;
			info: UserInfo;
			login: UserLogin;
			performance: UserPerformance;
		};
	};

	undefined;
}
