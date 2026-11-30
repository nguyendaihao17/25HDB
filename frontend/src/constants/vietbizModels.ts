export type VietBizModelId =
  | 'VietBiz G1'
  | 'VietBiz G2.1'
  | 'VietBiz G3 Pro'
  | 'VietBiz G3 Ultra';

export interface VietBizModelOption {
  id: VietBizModelId;
  label: string;
  tier: 'Free' | 'Plus' | 'Pro' | 'Enterprise';
  modelTier: 'standard' | 'balanced' | 'pro' | 'ultra';
  description: string;
}

export const VIETBIZ_MODELS: readonly VietBizModelOption[] = [
  {
    id: 'VietBiz G1',
    label: 'VietBiz G1',
    tier: 'Free',
    modelTier: 'standard',
    description: 'Nhanh · Tra cứu & bóc tách cơ bản',
  },
  {
    id: 'VietBiz G2.1',
    label: 'VietBiz G2.1',
    tier: 'Plus',
    modelTier: 'balanced',
    description: 'Cân bằng · Báo giá & dòng tiền',
  },
  {
    id: 'VietBiz G3 Pro',
    label: 'VietBiz G3 Pro',
    tier: 'Pro',
    modelTier: 'pro',
    description: 'CFO Chuyên sâu · Đàm phán & CCC',
  },
  {
    id: 'VietBiz G3 Ultra',
    label: 'VietBiz G3 Ultra',
    tier: 'Enterprise',
    modelTier: 'ultra',
    description: 'Toàn diện · Chuỗi & dữ liệu lớn',
  },
] as const;

export function getVietBizModelTier(modelId: VietBizModelId): VietBizModelId {
  return VIETBIZ_MODELS.some((m) => m.id === modelId) ? modelId : 'VietBiz G1';
}

const MODEL_STORAGE_KEY = 'vietbiz_selected_model';
export const MODEL_CHANGE_EVENT = 'vietbiz:model-change';

export function getStoredVietBizModel(): VietBizModelId {
  try {
    const saved = localStorage.getItem(MODEL_STORAGE_KEY);
    if (VIETBIZ_MODELS.some((m) => m.id === saved)) {
      return saved as VietBizModelId;
    }
  } catch {
    // ignore storage access errors
  }
  return 'VietBiz G1';
}

export function setStoredVietBizModel(modelId: VietBizModelId): void {
  try {
    localStorage.setItem(MODEL_STORAGE_KEY, modelId);
  } catch {
    // ignore storage access errors
  }
  window.dispatchEvent(new CustomEvent(MODEL_CHANGE_EVENT, { detail: modelId }));
}
