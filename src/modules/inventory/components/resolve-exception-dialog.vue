<template>
  <el-dialog
    v-model="visible"
    title="解决异常"
    width="500px"
    :close-on-click-modal="false"
  >
    <el-form :model="form" label-width="100px">
      <el-form-item label="流转单号">
        <el-input :value="transferOrderNumber" disabled />
      </el-form-item>
      <el-form-item label="解决备注">
        <el-input
          v-model="form.remark"
          type="textarea"
          :rows="4"
          placeholder="请输入解决备注(选填)"
          maxlength="500"
          show-word-limit
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" @click="handleSubmit" :loading="submitting">
        确认解决
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { useCool } from '/@/cool';

const props = defineProps<{
  visible: boolean;
  transferData: any;
}>();

const emit = defineEmits(['update:visible', 'success']);

const { service } = useCool();
const submitting = ref(false);

const form = reactive({
  remark: ''
});

const visible = computed({
  get: () => props.visible,
  set: (val) => emit('update:visible', val)
});

const transferOrderNumber = computed(() => props.transferData?.transferOrderNumber || '');

async function handleSubmit() {
  try {
    submitting.value = true;

    await service.inventory.transfer.resolveException({
      transferId: props.transferData?.id,
      resolveRemark: form.remark,
    });

    ElMessage.success('异常已解决');
    emit('success');
    visible.value = false;
    form.remark = '';
  } catch (error: any) {
    ElMessage.error(error.message || '操作失败');
  } finally {
    submitting.value = false;
  }
}

function handleCancel() {
  visible.value = false;
  form.remark = '';
}
</script>

<style scoped>
:deep(.el-textarea__inner) {
  font-family: inherit;
}
</style>
