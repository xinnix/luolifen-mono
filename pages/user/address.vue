<template>
	<page-meta
		:page-style="themeStore.pageStyle"
		background-color="#FAF8F5"
		background-text-style="dark"
		background-color-top="#FAF8F5"
		background-color-bottom="#FAF8F5"
	/>
    <cl-page>
        <view class="address-page">
            <!-- 地址列表 -->
            <view class="address-list">
                <view v-for="item in addressList" :key="item.id" class="address-item"
                    :class="{ 'selected': mode === 'select' && selectedId === item.id }"
                    @click="handleSelectAddress(item)">
                    <view class="address-content">
                        <view class="top-row">
                            <view class="name-phone">
                                <text class="contact">{{ item.contact }}</text>
                                <text class="phone">{{ item.phone }}</text>
                            </view>
                            <view v-if="item.isDefault" class="default-badge">默认</view>
                        </view>
                        <view class="address-detail">
                            {{ item.province }} {{ item.city }} {{ item.district }} {{ item.address }}
                        </view>
                    </view>

                    <!-- 编辑和删除按钮（选择模式下隐藏） -->
                    <view v-if="mode !== 'select'" class="address-actions">
                        <view class="action-btn" @click.stop="editAddress(item)">
                            <uni-icons type="compose" size="20" :color="THEME.text2" />
                        </view>
                        <view class="action-btn" @click.stop="deleteAddress(item)">
                            <uni-icons type="trash" size="20" :color="THEME.text2" />
                        </view>
                    </view>

                    <!-- 选择模式下显示选中图标 -->
                    <view v-if="mode === 'select'" class="select-icon">
                        <uni-icons :type="selectedId === item.id ? 'checkbox-filled' : 'circle'" :size="24"
                            :color="selectedId === item.id ? THEME.text1 : THEME.text4" />
                    </view>
                </view>

                <!-- 空状态 -->
                <view v-if="addressList.length === 0" class="empty-state">
                    <image class="empty-image" src="/static/empty/comm.png" mode="aspectFit" />
                    <text class="empty-text">暂无收货地址</text>
                </view>
            </view>

            <!-- 底部按钮：微信地址导入 + 手动添加 -->
            <view class="footer">
                <button class="import-btn" @click="importWechatAddress">
                    <uni-icons type="chatboxes" size="18" :color="THEME.primary" />
                    <text>微信地址导入</text>
                </button>
                <button class="add-btn" @click="addAddress">
                    <uni-icons type="plus" size="20" color="#fff" />
                    <text>添加新地址</text>
                </button>
            </view>

            <!-- 地址编辑弹窗 -->
            <cl-popup ref="editPopup" direction="bottom" size="90%">
                <view class="edit-container">
                    <view class="edit-header">
                        <text @click="closeEdit">取消</text>
                        <text class="edit-title">{{ editForm.id ? '编辑地址' : '新增地址' }}</text>
                        <text @click="saveAddress">保存</text>
                    </view>

                    <view class="edit-form">
                        <view class="form-item">
                            <view class="form-label">收货人</view>
                            <input class="form-input" v-model="editForm.contact" placeholder="请输入收货人姓名"
                                placeholder-class="input-placeholder" />
                        </view>

                        <view class="form-item">
                            <view class="form-label">手机号</view>
                            <input class="form-input" v-model="editForm.phone" type="number" maxlength="11"
                                placeholder="请输入手机号" placeholder-class="input-placeholder" />
                        </view>

                        <view class="form-item" @click="showRegionPicker">
                            <view class="form-label">所在地区</view>
                            <view class="form-select">
                                <text class="select-text" :class="{ placeholder: !editForm.province }">
                                    {{ getRegionText() || '请选择省市区' }}
                                </text>
                                <uni-icons type="right" size="16" :color="THEME.text4" />
                            </view>
                        </view>

                        <view class="form-item">
                            <view class="form-label">详细地址</view>
                            <textarea class="form-textarea" v-model="editForm.address" placeholder="请输入详细地址"
                                placeholder-class="input-placeholder" maxlength="200" />
                        </view>

                        <view class="form-item switch-item">
                            <view class="form-label">设为默认</view>
                            <switch :checked="editForm.isDefault" @change="onDefaultChange" :color="THEME.text1" />
                        </view>
                    </view>
                </view>
            </cl-popup>

            <!-- 地区选择器 -->
            <cl-popup ref="regionPopup" direction="bottom">
                <view class="picker-container">
                    <view class="picker-header">
                        <text @click="cancelRegion">取消</text>
                        <text class="picker-title">选择地区</text>
                        <text @click="confirmRegion">确定</text>
                    </view>
                    <picker-view class="picker-view" :value="regionIndex" @change="onRegionChange">
                        <picker-view-column>
                            <view class="picker-item" v-for="province in regionData" :key="province.value">
                                {{ province.label }}
                            </view>
                        </picker-view-column>
                        <picker-view-column>
                            <view class="picker-item" v-for="city in cities" :key="city.value">
                                {{ city.label }}
                            </view>
                        </picker-view-column>
                        <picker-view-column>
                            <view class="picker-item" v-for="district in districts" :key="district.value">
                                {{ district.label }}
                            </view>
                        </picker-view-column>
                    </picker-view>
                </view>
            </cl-popup>
        </view>
    </cl-page>
</template>

<script lang="ts" setup>
import { useThemeStore } from "/@/cool/store/theme";
import { reactive, ref, computed } from "vue";
import { useCool } from "/@/cool";
import { useUi } from "/$/cool-ui";
import { THEME } from "/@/styles/theme";
import { onLoad } from "@dcloudio/uni-app";
import { service } from "/@/cool";
import pcaData from "/@/static/pca.json";

const themeStore = useThemeStore();
// 地区数据接口
interface RegionItem {
    label: string;
    value: string;
    children?: RegionItem[];
}

// 将 pca.json 数据转换为组件所需格式
function convertPcaData(pcaData: Record<string, Record<string, string[]>>): RegionItem[] {
    const result: RegionItem[] = [];
    let provinceIndex = 0;

    for (const [province, cities] of Object.entries(pcaData)) {
        const provinceItem: RegionItem = {
            label: province,
            value: String(provinceIndex++).padStart(6, '0'),
            children: []
        };

        let cityIndex = 0;
        for (const [city, districts] of Object.entries(cities)) {
            const cityItem: RegionItem = {
                label: city,
                value: `${provinceItem.value}${String(cityIndex++).padStart(2, '0')}`,
                children: []
            };

            let districtIndex = 0;
            for (const district of districts) {
                cityItem.children!.push({
                    label: district,
                    value: `${cityItem.value}${String(districtIndex++).padStart(2, '0')}`
                });
            }

            provinceItem.children!.push(cityItem);
        }

        result.push(provinceItem);
    }

    return result;
}

// 加载省市区数据
const regionData = ref<RegionItem[]>([]);

// 异步加载地区数据
async function loadRegionData() {
    try {

        regionData.value = convertPcaData(pcaData);
    } catch (error) {
        console.error('加载地区数据失败:', error);
        // 如果加载失败,使用空数组
        regionData.value = [];
    }
}

const { router } = useCool();
const ui = useUi();

// 页面模式: manage-管理, select-选择
const mode = ref('manage');
const selectedId = ref<number | null>(null);

// 地址列表
const addressList = ref<any[]>([]);

// 编辑表单
const editForm = reactive({
    id: null as number | null,
    contact: "",
    phone: "",
    province: "",
    city: "",
    district: "",
    address: "",
    isDefault: false
});

// 弹窗引用
const editPopup = ref();
const regionPopup = ref();

// 地区选择器索引
const regionIndex = ref([0, 0, 0]);
const tempRegionIndex = ref([0, 0, 0]);

// 计算属性: 城市列表
const cities = computed(() => {
    const provinceIndex = tempRegionIndex.value[0];
    if (regionData.value[provinceIndex] && regionData.value[provinceIndex].children) {
        return regionData.value[provinceIndex].children;
    }
    return [];
});

// 计算属性: 区县列表
const districts = computed(() => {
    const provinceIndex = tempRegionIndex.value[0];
    const cityIndex = tempRegionIndex.value[1];
    if (cities.value[cityIndex] && cities.value[cityIndex].children) {
        return cities.value[cityIndex].children;
    }
    return [];
});

// 页面加载
onLoad((options: any) => {
    if (options.mode === 'select') {
        mode.value = 'select';
        if (options.selectedId) {
            selectedId.value = parseInt(options.selectedId);
        }
    }
    // 加载地区数据和地址列表
    loadRegionData();
    loadAddressList();
});

// 加载地址列表
async function loadAddressList() {
    try {
        ui.showLoading('加载中...');
        const res = await service.user.address.list();
        addressList.value = res || [];
        ui.hideLoading();
    } catch (err: any) {
        ui.hideLoading();
        ui.showToast(err.message || '加载失败');
    }
}

// 选择地址(选择模式)
function handleSelectAddress(item: any) {
    if (mode.value === 'select') {
        selectedId.value = item.id;
        // 返回上一页并传递选中的地址
        // 发送地址选择事件，供订单确认页面监听
        const addressData = {
            id: item.id,
            name: item.contact,
            phone: item.phone,
            province: item.province,
            city: item.city,
            district: item.district,
            detail: item.address,
            isDefault: item.isDefault
        };
        uni.$emit('onAddressSelected', addressData);
        setTimeout(() => {
            router.back();
        }, 100);
    }
}

// 添加地址
function addAddress() {
    // 重置表单
    editForm.id = null;
    editForm.contact = "";
    editForm.phone = "";
    editForm.province = "";
    editForm.city = "";
    editForm.district = "";
    editForm.address = "";
    editForm.isDefault = false;

    editPopup.value.open();
}

// 从微信地址簿导入：预填编辑表单，用户核对保存后才入库
function importWechatAddress() {
    uni.chooseAddress({
        success: (res) => {
            editForm.id = null;
            editForm.contact = res.userName;
            editForm.phone = res.telNumber;
            editForm.province = res.provinceName;
            editForm.city = res.cityName;
            editForm.district = res.countyName;
            editForm.address = res.detailInfo;
            editForm.isDefault = false;

            // 让地区选择器定位到导入的省市区
            setRegionIndex();

            editPopup.value.open();
        },
        fail: (err: any) => {
            const msg = err?.errMsg || '';
            if (msg.includes('cancel')) {
                // 用户取消，不提示
                return;
            }
            if (msg.includes('auth')) {
                ui.showToast('未授权微信地址，请手动添加');
                return;
            }
            ui.showToast('导入失败，请手动添加');
        }
    });
}

// 编辑地址
function editAddress(item: any) {
    editForm.id = item.id;
    editForm.contact = item.contact;
    editForm.phone = item.phone;
    editForm.province = item.province;
    editForm.city = item.city;
    editForm.district = item.district;
    editForm.address = item.address;
    editForm.isDefault = item.isDefault;

    // 设置地区选择器的初始值
    setRegionIndex();

    editPopup.value.open();
}

// 设置地区选择器索引
function setRegionIndex() {
    const provinceIndex = regionData.value.findIndex((p: RegionItem) => p.label === editForm.province);
    if (provinceIndex >= 0) {
        const cityIndex = regionData.value[provinceIndex].children?.findIndex((c: RegionItem) => c.label === editForm.city) || 0;
        const districtIndex = regionData.value[provinceIndex].children?.[cityIndex]?.children?.findIndex((d: RegionItem) => d.label === editForm.district) || 0;
        regionIndex.value = [provinceIndex, cityIndex, districtIndex];
    } else {
        regionIndex.value = [0, 0, 0];
    }
}

// 删除地址
function deleteAddress(item: any) {
    uni.showModal({
        title: '提示',
        content: '确定要删除这个地址吗？',
        success: async (res) => {
            if (res.confirm) {
                try {
                    ui.showLoading('删除中...');
                    await service.request({
                        url: '/app/user/address/delete',
                        method: 'POST',
                        data: { ids: [item.id] }
                    });
                    ui.hideLoading();
                    ui.showToast('删除成功');
                    loadAddressList();
                } catch (err: any) {
                    ui.hideLoading();
                    ui.showToast(err.message || '删除失败');
                }
            }
        }
    });
}

// 保存地址
async function saveAddress() {
    // 验证
    if (!editForm.contact) {
        ui.showToast('请输入收货人姓名');
        return;
    }
    if (!editForm.phone) {
        ui.showToast('请输入手机号');
        return;
    }
    if (!/^1[3-9]\d{9}$/.test(editForm.phone)) {
        ui.showToast('请输入正确的手机号');
        return;
    }
    if (!editForm.province || !editForm.city || !editForm.district) {
        ui.showToast('请选择所在地区');
        return;
    }
    if (!editForm.address) {
        ui.showToast('请输入详细地址');
        return;
    }

    try {
        ui.showLoading('保存中...');
        const url = editForm.id ? '/app/user/address/update' : '/app/user/address/add';
        if (editForm.id) {
            await service.user.address.update(editForm);
        } else {
            await service.user.address.add(editForm);
        }

        ui.hideLoading();
        ui.showToast('保存成功');
        closeEdit();
        loadAddressList();
    } catch (err: any) {
        ui.hideLoading();
        ui.showToast(err.message || '保存失败');
    }
}

// 关闭编辑弹窗
function closeEdit() {
    editPopup.value.close();
}

// 显示地区选择器
function showRegionPicker() {
    tempRegionIndex.value = [...regionIndex.value];
    regionPopup.value.open();
}

// 地区选择改变
function onRegionChange(e: any) {
    const newValue = e.detail.value;
    const oldValue = tempRegionIndex.value;

    // 如果省份改变，重置市和区的索引
    if (newValue[0] !== oldValue[0]) {
        tempRegionIndex.value = [newValue[0], 0, 0];
    }
    // 如果市改变，重置区的索引
    else if (newValue[1] !== oldValue[1]) {
        tempRegionIndex.value = [newValue[0], newValue[1], 0];
    }
    // 只有区改变
    else {
        tempRegionIndex.value = newValue;
    }
}

// 确认地区选择
function confirmRegion() {
    regionIndex.value = [...tempRegionIndex.value];
    const province = regionData.value[regionIndex.value[0]];
    const city = cities.value[regionIndex.value[1]];
    const district = districts.value[regionIndex.value[2]];

    editForm.province = province.label;
    editForm.city = city.label;
    editForm.district = district.label;

    regionPopup.value.close();
}

// 取消地区选择
function cancelRegion() {
    regionPopup.value.close();
}

// 获取地区文本
function getRegionText() {
    if (editForm.province && editForm.city && editForm.district) {
        return `${editForm.province} ${editForm.city} ${editForm.district}`;
    }
    return '';
}

// 默认地址开关改变
function onDefaultChange(e: any) {
    editForm.isDefault = e.detail.value;
}
</script>

<style lang="scss" scoped>
.address-page {
    background: $app-bg-page;
    min-height: 100vh;
    padding-bottom: 160rpx;
}

.address-list {
    margin-top: 16rpx;
}

.address-item {
    background: $app-bg-card;
    margin-bottom: 16rpx;
    padding: 32rpx;
    display: flex;
    align-items: center;
    position: relative;

    &.selected {
        border: 2rpx solid $app-text-1;
    }

    .address-content {
        flex: 1;
        margin-right: 16rpx;

        .top-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 16rpx;

            .name-phone {
                display: flex;
                align-items: center;
                gap: 16rpx;

                .contact {
                    font-size: $app-font-title;
                    font-weight: bold;
                    color: $app-text-1;
                }

                .phone {
                    font-size: $app-font-body-lg;
                    color: $app-text-2;
                    font-family: $app-font-number;
                }
            }

            /* 默认标签：主色小块 */
            .default-badge {
                padding: 4rpx 16rpx;
                background: $app-color-primary;
                color: $app-text-inverse;
                font-size: $app-font-caption;
                border-radius: $app-radius-sm;
            }
        }

        .address-detail {
            font-size: $app-font-body;
            color: $app-text-2;
            line-height: 1.6;
        }
    }

    .address-actions {
        display: flex;
        gap: 24rpx;

        .action-btn {
            padding: 8rpx;
        }
    }

    .select-icon {
        padding: 8rpx;
    }
}

.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 120rpx 0;

    .empty-image {
        width: 240rpx;
        height: 240rpx;
        margin-bottom: 32rpx;
    }

    .empty-text {
        font-size: $app-font-body;
        color: $app-text-3;
    }
}

.footer {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 24rpx 32rpx;
    // 底部固定容器补安全区
    padding-bottom: calc(24rpx + env(safe-area-inset-bottom));
    background: $app-bg-card;
    border-top: 1rpx solid $app-border-color;
    display: flex;
    gap: 16rpx;

    /* 微信地址导入：描边次按钮 */
    .import-btn {
        flex: 1;
        height: $app-btn-height;
        background: $app-bg-card;
        color: $app-color-primary;
        border: 1rpx solid $app-color-primary;
        font-size: $app-font-body-lg;
        font-weight: 500;
        border-radius: $app-radius-pill;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8rpx;

        &::after {
            border: none;
        }
    }

    /* 添加新地址：主按钮规格（高 88 / 胶囊 / 品牌渐变 / 主投影） */
    .add-btn {
        flex: 1;
        height: $app-btn-height;
        background: $app-gradient-primary;
        color: $app-text-inverse;
        font-size: $app-font-body-lg;
        font-weight: bold;
        border-radius: $app-radius-pill;
        border: none;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8rpx;
        box-shadow: $app-shadow-primary;

        &::after {
            border: none;
        }
    }
}

.edit-container {
    background: $app-bg-card;
    border-radius: $app-radius-lg $app-radius-lg 0 0;
    max-height: 90vh;
    display: flex;
    flex-direction: column;

    .edit-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 32rpx;
        border-bottom: 1rpx solid $app-border-color;

        .edit-title {
            font-size: $app-font-title;
            font-weight: bold;
            color: $app-text-1;
        }

        /* 取消/保存操作文字：品牌主色 */
        text {
            font-size: $app-font-body-lg;
            color: $app-color-primary;
        }
    }

    .edit-form {
        flex: 1;
        overflow-y: auto;
        padding: 0 32rpx;

        .form-item {
            display: flex;
            align-items: flex-start;
            padding: 32rpx 0;
            border-bottom: 1rpx solid $app-border-color;

            &.switch-item {
                align-items: center;
            }

            &:last-child {
                border-bottom: none;
            }

            .form-label {
                width: 140rpx;
                font-size: $app-font-body-lg;
                color: $app-text-2;
                margin-right: 32rpx;
                padding-top: 4rpx;
            }

            .form-input {
                flex: 1;
                font-size: $app-font-body-lg;
                color: $app-text-1;
            }

            .form-textarea {
                flex: 1;
                font-size: $app-font-body-lg;
                color: $app-text-1;
                min-height: 120rpx;
            }

            .form-select {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: space-between;

                .select-text {
                    font-size: $app-font-body-lg;
                    color: $app-text-1;

                    &.placeholder {
                        color: $app-text-3;
                    }
                }
            }
        }
    }
}

.picker-container {
    background: $app-bg-card;
    border-radius: $app-radius-lg $app-radius-lg 0 0;

    .picker-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 32rpx;
        border-bottom: 1rpx solid $app-border-color;

        .picker-title {
            font-size: $app-font-title;
            font-weight: bold;
            color: $app-text-1;
        }

        /* 取消/确定操作文字：品牌主色 */
        text {
            font-size: $app-font-body-lg;
            color: $app-color-primary;
        }
    }

    .picker-view {
        height: 400rpx;
    }

    .picker-item {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 80rpx;
        font-size: $app-font-body-lg;
        color: $app-text-1;
    }
}

.input-placeholder {
    color: $app-text-3;
}
</style>
