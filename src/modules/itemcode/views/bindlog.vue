<template>
    <cl-crud ref="Crud">
        <cl-row>
            <!-- 刷新按钮 -->
            <cl-refresh-btn />
            <!-- 绑定按钮 -->
            <!-- <el-button type="primary" @click="openBindDialog">
                <el-icon>
                    <plus />
                </el-icon>
                绑定套盒
            </el-button> -->
            <!-- 删除按钮 -->
            <cl-multi-delete-btn />
            <cl-flex1 />
            <!-- 条件搜索 -->
            <cl-search ref="Search" />
        </cl-row>

        <cl-row>
            <!-- 数据表格 -->
            <cl-table ref="Table" />
        </cl-row>

        <cl-row>
            <cl-flex1 />
            <!-- 分页控件 -->
            <cl-pagination />
        </cl-row>

        <!-- 新增、编辑 -->
        <cl-upsert ref="Upsert" />

        <!-- 绑定弹窗 -->
        <el-dialog v-model="bindDialogVisible" title="套盒码绑定" width="80%" :close-on-click-modal="false"
            :close-on-press-escape="false">
            <div class="bind-container">
                <!-- 左侧操作区 -->
                <div class="bind-left">
                    <div class="scan-section">
                        <h3>1. 扫描套盒码（主码）</h3>
                        <el-input v-model="mainCodeInput" placeholder="请扫描或输入套盒码" @keyup.enter="scanMainCode"
                            :disabled="mainCodeInfo !== null">
                            <template #append>
                                <el-button @click="scanMainCode" :disabled="!mainCodeInput || mainCodeInfo !== null"
                                    :loading="scanningMainCode">
                                    扫描
                                </el-button>
                            </template>
                        </el-input>

                        <!-- 主码信息展示 -->
                        <div v-if="mainCodeInfo" class="main-code-info">
                            <el-descriptions :column="2" border size="small">
                                <el-descriptions-item label="套盒码">{{ mainCodeInfo.codeValue }}</el-descriptions-item>
                                <!-- <el-descriptions-item label="产品名称">{{ mainCodeInfo.productName }}</el-descriptions-item> -->
                                <!-- <el-descriptions-item label="品牌名称">{{ mainCodeInfo.brandName }}</el-descriptions-item> -->
                                <el-descriptions-item label="状态">
                                    <el-tag :type="mainCodeInfo.canBind ? 'success' : 'danger'">
                                        {{ mainCodeInfo.canBind ? '可绑定' : '已使用' }}
                                    </el-tag>
                                </el-descriptions-item>
                            </el-descriptions>
                            <el-button type="text" @click="resetMainCode" class="reset-btn">重新扫描主码</el-button>
                        </div>
                    </div>

                    <div class="scan-section" v-if="mainCodeInfo && mainCodeInfo.canBind">
                        <h3>2. 扫描绑定码</h3>
                        <el-input v-model="boundCodeInput" placeholder="请扫描或输入产品码" @keyup.enter="scanBoundCode">
                            <template #append>
                                <el-button @click="scanBoundCode" :disabled="!boundCodeInput"
                                    :loading="scanningBoundCode">
                                    添加
                                </el-button>
                            </template>
                        </el-input>
                        <div class="bound-codes-list">
                            <div v-for="(code, index) in boundCodes" :key="index" class="bound-code-item">
                                <span class="code-value">{{ code.codeValue }}</span>
                                <span class="code-product">{{ code.productName }}</span>
                                <el-button type="text" size="small" @click="removeBoundCode(index)" class="remove-btn">
                                    移除
                                </el-button>
                            </div>
                        </div>
                    </div>

                    <div class="action-section" v-if="boundCodes.length > 0">

                        <div class="action-buttons">
                            <el-button @click="resetCurrentBind">清空当前绑定</el-button>
                            <el-button @click="confirmAndnextBind">绑定下一个套盒</el-button>

                        </div>
                    </div>
                </div>

                <!-- 右侧结果区 -->
                <div class="bind-right">
                    <div class="stats-section">
                        <h3>绑定统计</h3>
                        <div class="stats-cards">
                            <div class="stat-card">
                                <div class="stat-number">{{ bindDatas.length }}</div>
                                <div class="stat-label">已完成套盒</div>
                            </div>
                        </div>
                    </div>

                    <div class="completed-binds-section" v-if="bindDatas.length > 0">
                        <h3>已绑定</h3>
                        <div class="completed-list">
                            <div v-for="(bind, index) in bindDatas" :key="index" class="completed-item">
                                <div class="completed-header">
                                    <div class="main-code-info">
                                        <el-tag type="primary" size="small">主码</el-tag>
                                        <span class="main-code">{{ bind.mainCode }}</span>
                                        <span class="bound-count">({{ bind.boundCodes.length }}个绑定码)</span>
                                    </div>
                                    <el-button type="text" size="small" @click="removeBindData(index)"
                                        class="remove-bind-btn" :icon="Delete">
                                        删除
                                    </el-button>
                                </div>
                                <div class="bound-codes-detail">
                                    <div class="bound-codes-header">
                                        <el-tag type="success" size="small">绑定码</el-tag>
                                    </div>
                                    <div class="bound-codes-grid">
                                        <div v-for="(boundCode, codeIndex) in bind.boundCodes" :key="codeIndex"
                                            class="bound-code-chip">
                                            {{ boundCode }}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <template #footer>
                <el-button type="primary" @click="() => confirmBind()" :loading="binding">确认绑定</el-button>
            </template>
        </el-dialog>

        <!-- 详情弹窗 -->
        <el-dialog v-model="detailDialogVisible" title="绑定详情" width="80%" height="70vh"
            :resize-directions="['top', 'bottom']">
            <div v-if="bindDetail">
                <!-- 基本信息 -->
                <div class="detail-section">
                    <h3>基本信息</h3>
                    <el-descriptions :column="3" border>
                        <el-descriptions-item label="操作时间">{{ bindDetail.operatorTime }}</el-descriptions-item>
                        <el-descriptions-item label="操作人">{{ bindDetail.operatorName }}</el-descriptions-item>
                        <el-descriptions-item label="状态">
                            <el-tag :type="bindDetail.status === 1 ? 'success' : 'danger'">
                                {{ bindDetail.status === 1 ? '绑定成功' : '绑定失败' }}
                            </el-tag>
                        </el-descriptions-item>
                        <el-descriptions-item label="套盒数量">{{ bindDetail.bindDatas?.length || 0
                        }}</el-descriptions-item>
                        <el-descriptions-item label="备注">{{ bindDetail.remark || '无' }}</el-descriptions-item>
                    </el-descriptions>
                </div>

                <!-- 套盒绑定详情 -->
                <div class="detail-section" v-if="bindDetail.bindDatas && bindDetail.bindDatas.length > 0">
                    <h3>套盒绑定详情</h3>
                    <div class="bind-details-container">
                        <el-collapse v-model="activeCollapseItems" accordion>
                            <el-collapse-item v-for="(bindData, index) in bindDetail.bindDatas" :key="index"
                                :name="index.toString()" class="bind-collapse-item">
                                <template #title>
                                    <div class="collapse-title">
                                        <el-tag type="primary" size="small">套盒 {{ index + 1 }}</el-tag>
                                        <span class="main-code-value">{{ bindData.mainCode }}</span>
                                        <el-tag size="small" type="info">{{ bindData.boundCodes?.length || 0
                                            }}个绑定码</el-tag>
                                    </div>
                                </template>
                                <div class="bound-codes-content">
                                    <div class="bound-codes-header">
                                        <el-tag type="success" size="small">绑定码列表</el-tag>
                                    </div>
                                    <div class="bound-codes-grid"
                                        v-if="bindData.boundCodes && bindData.boundCodes.length > 0">
                                        <div v-for="(boundCode, codeIndex) in bindData.boundCodes" :key="codeIndex"
                                            class="bound-code-chip">
                                            <span class="code-value">{{ boundCode }}</span>
                                        </div>
                                    </div>
                                    <el-empty v-if="!bindData.boundCodes || bindData.boundCodes.length === 0"
                                        description="暂无绑定码" :image-size="40"></el-empty>
                                </div>
                            </el-collapse-item>
                        </el-collapse>
                    </div>
                </div>
            </div>
        </el-dialog>
    </cl-crud>
</template>

<script lang="ts" setup>
defineOptions({
    name: "itemcode-bindlog",
});

import { useCrud, useTable, useUpsert, useSearch } from "@cool-vue/crud";
import { useCool } from "/@/cool";
import { useI18n } from "vue-i18n";
import { ref, reactive, onMounted } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Plus, Delete, ArrowDown } from '@element-plus/icons-vue';

const { service } = useCool();
const { t } = useI18n();

// 类型定义
interface CodeInfo {
    id: number;
    codeValue: string;
    productId: number;
    productName: string;
    brandId: number;
    brandName: string;
    canBind: boolean;
    status: number;
    type: string;
}

interface BindData {
    mainCode: string | null;
    boundCodes: string[];
}

// 绑定弹窗相关
const bindDialogVisible = ref(false);
const detailDialogVisible = ref(false);

// 绑定数据
const mainCodeInput = ref('');
const boundCodeInput = ref('');
const bindRemark = ref('');
const mainCodeInfo = ref<CodeInfo | null>(null);
const boundCodes = ref<CodeInfo[]>([]);
const curBindData = ref<BindData | null>(null);
const bindDatas = ref<BindData[]>([]);
const bindDetail = ref<any>(null);
const activeCollapseItems = ref<string[]>([]);

// 加载状态
const scanningMainCode = ref(false);
const scanningBoundCode = ref(false);
const binding = ref(false);

// 音效对象
const successAudio = new Audio();
const errorAudio = new Audio();

// 初始化音效（使用Web Audio API生成简单的提示音）
function initAudioEffects() {
    // 创建成功提示音（高音调）
    const successAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const successBuffer = successAudioContext.createBuffer(1, 22050, 22050);
    const successData = successBuffer.getChannelData(0);

    for (let i = 0; i < 22050; i++) {
        successData[i] = Math.sin(2 * Math.PI * 800 * i / 22050) * 0.3 * Math.exp(-i / 5000);
    }

    const successBlob = bufferToWave(successBuffer, 22050);
    successAudio.src = URL.createObjectURL(successBlob);

    // 创建错误提示音（低音调）
    const errorAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const errorBuffer = errorAudioContext.createBuffer(1, 22050, 22050);
    const errorData = errorBuffer.getChannelData(0);

    for (let i = 0; i < 22050; i++) {
        errorData[i] = Math.sin(2 * Math.PI * 300 * i / 22050) * 0.3 * Math.exp(-i / 3000);
    }

    const errorBlob = bufferToWave(errorBuffer, 22050);
    errorAudio.src = URL.createObjectURL(errorBlob);
}

// 将AudioBuffer转换为WAV格式
function bufferToWave(abuffer: AudioBuffer, len: number) {
    const numOfChan = abuffer.numberOfChannels;
    const length = len * numOfChan * 2 + 44;
    const buffer = new ArrayBuffer(length);
    const view = new DataView(buffer);
    const channels: Float32Array[] = [];
    let sample;
    let offset = 0;
    let pos = 0;

    // write WAVE header
    setUint32(0x46464952); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x45564157); // "WAVE"
    setUint32(0x20746d66); // "fmt " chunk
    setUint32(16); // length = 16
    setUint16(1); // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(abuffer.sampleRate);
    setUint32(abuffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2); // block-align
    setUint16(16); // 16-bit (hardcoded in this demo)
    setUint32(0x61746164); // "data" - chunk
    setUint32(length - pos - 4); // chunk length

    // write interleaved data
    for (let i = 0; i < abuffer.numberOfChannels; i++)
        channels.push(abuffer.getChannelData(i));

    while (pos < length) {
        for (let i = 0; i < numOfChan; i++) {
            sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
            sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767) | 0; // scale to 16-bit signed int
            view.setInt16(pos, sample, true); // write 16-bit sample
            pos += 2;
        }
        offset++; // next source sample
    }

    function setUint16(data: number) {
        view.setUint16(pos, data, true);
        pos += 2;
    }

    function setUint32(data: number) {
        view.setUint32(pos, data, true);
        pos += 4;
    }

    return new Blob([buffer], { type: 'audio/wav' });
}

// 播放成功音效
function playSuccessSound() {
    try {
        successAudio.currentTime = 0;
        successAudio.play().catch(e => console.log('播放成功音效失败:', e));
    } catch (error) {
        console.log('播放成功音效失败:', error);
    }
}

// 播放错误音效
function playErrorSound() {
    try {
        errorAudio.currentTime = 0;
        errorAudio.play().catch(e => console.log('播放错误音效失败:', e));
    } catch (error) {
        console.log('播放错误音效失败:', error);
    }
}

// 打开绑定弹窗
const openBindDialog = () => {
    bindDialogVisible.value = true;
    resetAll();
};

// 扫描主码
const scanMainCode = async () => {
    if (!mainCodeInput.value.trim()) {
        ElMessage.warning('请输入套盒码');
        return;
    }

    //扫码主码时还要检查是否已经被此次绑定过
    if (bindDatas.value.some(bind => bind.mainCode === mainCodeInput.value.trim())) {
        ElMessage.warning('该套盒码已被此次绑定过');
        playErrorSound(); // 播放错误音效
        return;
    }
    //还要判断是不是此次已经被绑定到到其他套盒
    if (bindDatas.value.some(bind => bind.boundCodes.includes(mainCodeInput.value.trim()))) {
        ElMessage.warning('该套盒码已被此次绑定到到其他套盒');
        playErrorSound(); // 播放错误音效
        return;
    }


    scanningMainCode.value = true;
    try {
        const res = await service.itemcode.bindlog.getCodeInfo({ code: mainCodeInput.value.trim() });
        mainCodeInfo.value = res;

        if (!res.canBind) {
            ElMessage.warning('该码已被使用，无法绑定');
            playErrorSound(); // 播放错误音效
        } else {
            ElMessage.success('套盒码验证成功');
            playSuccessSound(); // 播放成功音效
        }
    } catch (error: any) {
        ElMessage.error(error.message || '获取码信息失败');
        playErrorSound(); // 播放错误音效
        mainCodeInput.value = '';
    } finally {
        scanningMainCode.value = false;
    }
};

// 扫描绑定码
const scanBoundCode = async () => {
    if (!boundCodeInput.value.trim()) {
        ElMessage.warning('请输入产品码');
        return;
    }

    // 检查是否重复
    const codeValue = boundCodeInput.value.trim();
    if (boundCodes.value.some(code => code.codeValue === codeValue)) {
        ElMessage.warning('该码已在绑定列表中');
        playErrorSound(); // 播放错误音效
        boundCodeInput.value = '';
        return;
    }

    scanningBoundCode.value = true;
    try {
        const res = await service.itemcode.bindlog.getCodeInfo({ code: codeValue });

        if (res.parentCodeValue) {
            ElMessage.warning('该码已被使用，无法绑定');
            playErrorSound(); // 播放错误音效
            boundCodeInput.value = '';
            return;
        }

        boundCodes.value.push(res);
        boundCodeInput.value = '';
        ElMessage.success(`已添加产品码: ${res.codeValue}`);
        playSuccessSound(); // 播放成功音效
    } catch (error: any) {
        ElMessage.error(error.message || '获取码信息失败');
        playErrorSound(); // 播放错误音效
        boundCodeInput.value = '';
    } finally {
        scanningBoundCode.value = false;
    }
};

// 移除绑定码
const removeBoundCode = (index: number) => {
    boundCodes.value.splice(index, 1);
    ElMessage.success('已移除');
    playSuccessSound(); // 播放成功音效
};

// 重置主码
const resetMainCode = () => {
    mainCodeInput.value = '';
    mainCodeInfo.value = null;
    boundCodes.value = [];
};

// 清空当前绑定
const resetCurrentBind = () => {
    boundCodes.value = [];
    boundCodeInput.value = '';
    bindRemark.value = '';
};

// 绑定下一个套盒
const confirmAndnextBind = async () => {
    bindDatas.value.push({
        mainCode: mainCodeInfo.value?.codeValue || null,
        boundCodes: boundCodes.value.map(code => code.codeValue),
    });

    mainCodeInfo.value = null;
    mainCodeInput.value = '';
    boundCodes.value = [];
};

// 删除绑定数据
const removeBindData = (index: number) => {
    ElMessageBox.confirm(
        `确认删除绑定：${bindDatas.value[index].mainCode}？`,
        '删除确认',
        {
            confirmButtonText: '确认',
            cancelButtonText: '取消',
            type: 'warning',
        }
    ).then(() => {
        bindDatas.value.splice(index, 1);
        ElMessage.success('删除成功');
    }).catch(() => {
        // 用户取消删除
    });
};

// 确认绑定
const confirmBind = async (closeDialog = true) => {
    if (bindDatas.value.length === 0) {
        ElMessage.warning('请先扫描套盒码和绑定码');
        return;
    }

    binding.value = true;
    try {


        const res = await service.itemcode.bindlog.bindCodes({
            bindDatas: bindDatas.value,
            remark: bindRemark.value,
        });

        ElMessage.success(`绑定成功！完成了 ${bindDatas.value.length} 个套盒的绑定`);
        playSuccessSound(); // 播放成功音效

        // 重置当前绑定
        mainCodeInput.value = '';
        mainCodeInfo.value = null;
        boundCodes.value = [];
        bindRemark.value = '';

        if (closeDialog) {
            bindDialogVisible.value = false;
            Crud.value?.refresh();
        }
    } catch (error: any) {
        ElMessage.error(error.message || '绑定失败');
        playErrorSound(); // 播放错误音效
    } finally {
        binding.value = false;
    }
};

// 重置所有
const resetAll = () => {
    mainCodeInput.value = '';
    boundCodeInput.value = '';
    bindRemark.value = '';
    mainCodeInfo.value = null;
    boundCodes.value = [];
};

// 查看详情
const viewDetail = async (row: any) => {
    try {
        const res = await service.itemcode.bindlog.getBindDetail({
            id: row.id,
        });
        bindDetail.value = res;
        // 清空展开状态，默认收缩
        activeCollapseItems.value = [];
        detailDialogVisible.value = true;
    } catch (error: any) {
        ElMessage.error(error.message || '获取详情失败');
    }
};

// 计算平均绑定数
const calculateAverageBindCount = () => {
    if (!bindDetail.value?.bindDatas || bindDetail.value.bindDatas.length === 0) {
        return 0;
    }

    const totalBoundCount = bindDetail.value.bindDatas.reduce((sum: number, bindData: any) => {
        return sum + (bindData.boundCodes?.length || 0);
    }, 0);

    const boxCount = bindDetail.value.bindDatas.length;
    return Math.round((totalBoundCount / boxCount) * 10) / 10; // 保留一位小数
};

// cl-upsert
const Upsert = useUpsert({
    items: [
        {
            label: t("主码"),
            prop: "mainCode",
            component: { name: "el-input", props: { clearable: true, readonly: true } },
            span: 12,
            required: true,
        },
        {
            label: t("主码产品名称"),
            prop: "productName",
            component: { name: "el-input", props: { clearable: true, readonly: true } },
            span: 12,
        },
        {
            label: t("操作人"),
            prop: "binderName",
            component: { name: "el-input", props: { clearable: true, readonly: true } },
            span: 12,
        },
        {
            label: t("操作时间"),
            prop: "bindTime",
            component: {
                name: "el-date-picker",
                props: { type: "datetime", valueFormat: "YYYY-MM-DD HH:mm:ss", readonly: true },
            },
            span: 12,
        },
        {
            label: t("绑定数量"),
            prop: "boundCount",
            component: { name: "el-input-number", props: { readonly: true } },
            span: 12,
        },
        {
            label: t("状态"),
            prop: "status",
            component: {
                name: "el-select",
                props: {
                    clearable: true,
                    disabled: true
                },
                options: [
                    { label: "绑定失败", value: 0 },
                    { label: "绑定成功", value: 1 },
                    { label: "解绑成功", value: 2 }
                ]
            },
            span: 12,
        },
        {
            label: t("备注"),
            prop: "remark",
            component: {
                name: "el-input",
                props: {
                    type: "textarea",
                    rows: 3,
                    readonly: true
                }
            },
            span: 24,
        },
    ],
});

// cl-table
const Table = useTable({
    columns: [
        { type: "selection" },

        { label: t("品牌名称"), prop: "brandName", minWidth: 80, align: "center" },
        { label: t("商品名称"), prop: "productName", minWidth: 80, align: "center" },
        { label: t("正品码"), prop: "productno", minWidth: 80, align: "center" },
        { label: t("主码"), prop: "mainCode", minWidth: 80, align: "center" },
        { label: t("绑定码"), prop: "bindCodes", minWidth: 80, align: "center" },
        {
            label: t("状态"),
            prop: "status",
            minWidth: 80,
            align: "center",
            dict: [
                { label: "待确认", value: 0, type: "info" },
                { label: "绑定成功", value: 1, type: "success" },
                { label: "解绑成功", value: 2, type: "danger" },
                { label: "解绑失败", value: 3, type: "danger" }
            ]
        },
        { label: t("绑定人"), prop: "binderName", minWidth: 100 },
        {
            label: t("绑定时间"),
            prop: "bindTime",
            minWidth: 170,

        },
        { label: t("解绑人"), prop: "unbinderName", minWidth: 100 },
        { label: t("解绑时间"), prop: "unbindTime", minWidth: 170, sortable: "custom", component: { name: "cl-date-text" } },
        {
            label: t("创建时间"),
            prop: "createTime",
            minWidth: 170,
            sortable: "desc",
            component: { name: "cl-date-text" },
        },
        {
            type: "op",
            buttons: [
                {
                    label: "详情",
                    type: "button",
                    onClick: ({ scope }) => viewDetail(scope.row)
                },
                {
                    label: "撤销",
                    type: "button",
                    onClick: ({ scope }) => unBindCodes(scope.row)
                },
            ]
        },
    ],
});

// cl-search
const Search = useSearch();

// cl-crud
const Crud = useCrud(
    {
        service: service.itemcode.bindlog,
    },
    (app) => {
        app.refresh();
    },
);

// 撤销绑定
const unBindCodes = async (row: any) => {
    ElMessageBox.confirm(
        `确认撤销绑定？`,
        '撤销确认',
        {
            confirmButtonText: '确认',
            cancelButtonText: '取消',
            type: 'warning',
        }
    ).then(async () => {

        await service.itemcode.bindlog.unbindCodes({ bindLogId: row.id });
        ElMessage.success('撤销成功');
        Crud.value?.refresh();
    }).catch(() => {
        // 用户取消撤销
    });
};

// 刷新
function refresh(params?: any) {
    Crud.value?.refresh(params);
}

// 在组件挂载时初始化音效
onMounted(() => {
    try {
        initAudioEffects();
    } catch (error) {
        console.log('初始化音效失败:', error);
    }
});
</script>

<style lang="scss" scoped>
.bind-container {
    display: flex;
    gap: 20px;
    height: 600px;
}

.bind-left {
    flex: 1;
    padding-right: 20px;
    border-right: 1px solid #ebeef5;

    .scan-section {
        margin-bottom: 30px;

        h3 {
            color: #409eff;
            margin-bottom: 15px;
            font-size: 16px;
        }

        .main-code-info {
            margin-top: 15px;
            padding: 15px;
            background: #f0f9ff;
            border-radius: 6px;

            .reset-btn {
                margin-top: 10px;
                color: #409eff;
            }
        }

        .bound-codes-list {
            margin-top: 15px;
            max-height: 300px;
            overflow-y: auto;
            border: 1px solid #ebeef5;
            border-radius: 6px;
            background: #fff;

            .bound-code-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 10px 15px;
                border-bottom: 1px solid #f5f7fa;

                &:last-child {
                    border-bottom: none;
                }

                .code-value {
                    font-family: 'Courier New', monospace;
                    font-weight: bold;
                    color: #409eff;
                    margin-right: 15px;
                }

                .code-product {
                    flex: 1;
                    color: #606266;
                }

                .remove-btn {
                    color: #f56c6c;

                    &:hover {
                        color: #f56c6c;
                        background: #fef0f0;
                    }
                }
            }
        }
    }

    .action-section {
        h3 {
            color: #409eff;
            margin-bottom: 15px;
            font-size: 16px;
        }

        .action-buttons {
            margin-top: 15px;
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
        }
    }
}

.bind-right {
    flex: 1;
    padding-left: 20px;

    h3 {
        color: #409eff;
        margin-bottom: 15px;
        font-size: 16px;
    }

    .stats-section {
        margin-bottom: 30px;

        .stats-cards {
            display: flex;
            gap: 15px;

            .stat-card {
                flex: 1;
                padding: 20px;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                border-radius: 8px;
                color: white;
                text-align: center;

                .stat-number {
                    font-size: 28px;
                    font-weight: bold;
                    margin-bottom: 5px;
                }

                .stat-label {
                    font-size: 12px;
                    opacity: 0.9;
                }
            }
        }
    }

    .completed-binds-section {
        .completed-list {
            max-height: 400px;
            overflow-y: auto;
            border: 1px solid #ebeef5;
            border-radius: 6px;

            .completed-item {
                margin-bottom: 15px;
                border: 1px solid #e4e7ed;
                border-radius: 6px;
                background: #f8f9fa;

                &:last-child {
                    margin-bottom: 0;
                }

                .completed-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 12px 15px;
                    background: #fff;
                    border-radius: 6px 6px 0 0;
                    border-bottom: 1px solid #e4e7ed;

                    .main-code-info {
                        display: flex;
                        align-items: center;
                        gap: 10px;

                        .main-code {
                            font-family: 'Courier New', monospace;
                            font-weight: bold;
                            color: #409eff;
                            font-size: 14px;
                        }

                        .bound-count {
                            color: #909399;
                            font-size: 12px;
                        }
                    }

                    .remove-bind-btn {
                        color: #f56c6c;

                        &:hover {
                            color: #f56c6c;
                            background: #fef0f0;
                        }
                    }
                }

                .bound-codes-detail {
                    padding: 12px 15px;

                    .bound-codes-header {
                        margin-bottom: 10px;
                    }

                    .bound-codes-grid {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 8px;

                        .bound-code-chip {
                            padding: 4px 8px;
                            background: #e8f5e8;
                            border: 1px solid #b3d8b3;
                            border-radius: 4px;
                            font-family: 'Courier New', monospace;
                            font-size: 12px;
                            color: #67c23a;
                            font-weight: 500;
                        }
                    }
                }
            }
        }
    }
}

:deep(.el-dialog__body) {
    padding-top: 10px;
}

:deep(.el-descriptions) {
    margin-top: 10px;
}

// 详情弹窗样式
.detail-section {
    margin-bottom: 24px;

    h3 {
        color: #409eff;
        margin-bottom: 16px;
        font-size: 16px;
        font-weight: 600;
        border-left: 3px solid #409eff;
        padding-left: 12px;
    }
}

.bind-details-container {
    max-height: 500px;
    overflow-y: auto;
    padding-right: 8px;

    .bind-collapse-item {
        margin-bottom: 12px;
        border: 1px solid #e4e7ed;
        border-radius: 8px;

        &:last-child {
            margin-bottom: 0;
        }

        .collapse-title {
            display: flex;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
            width: 100%;

            .main-code-value {
                font-family: 'Courier New', monospace;
                font-weight: 600;
                color: #409eff;
                font-size: 14px;
            }
        }

        .bound-codes-content {
            padding: 16px;
            border-top: 1px solid #f0f0f0;
            background-color: #fafbfc;

            .bound-codes-header {
                margin-bottom: 12px;
            }

            .bound-codes-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
                gap: 8px;
                max-height: 200px;
                overflow-y: auto;

                .bound-code-chip {
                    background: #f0f9ff;
                    border: 1px solid #c6e2ff;
                    border-radius: 4px;
                    padding: 6px 12px;
                    font-size: 12px;
                    text-align: center;

                    .code-value {
                        font-family: 'Courier New', monospace;
                        color: #67c23a;
                        font-weight: 500;
                    }
                }
            }
        }
    }
}

.stat-card {
    padding: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border-radius: 8px;
    color: white;
    text-align: center;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);

    .stat-number {
        font-size: 28px;
        font-weight: bold;
        margin-bottom: 8px;
        line-height: 1;
    }

    .stat-label {
        font-size: 14px;
        opacity: 0.9;
        font-weight: 500;
    }
}
</style>
