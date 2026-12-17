// 圖鑑卡片要顯示的資料，由保單區塊算出來
import { BLOCK_DEFINITIONS, type BlockId, type CoverBlock } from "../types/cover";
import { blockRules } from "./rules";
import { formatShort, Tone, viewBlock } from "./status";

/** 卡片編號：No.01 */
export const formatCardNumber = (id: BlockId) => `No.${String(BLOCK_DEFINITIONS[id].no).padStart(2, "0")}`;

export function createCardViewModel(block: CoverBlock) {
  const definition = BLOCK_DEFINITIONS[block.id];
  const { tone, level, current } = viewBlock(block);
  const isCollected = tone !== Tone.Gap;
  return {
    id: block.id,
    label: formatCardNumber(block.id),
    title: definition.label,
    desc: definition.desc,
    icon: definition.icon,
    seed: definition.no,
    tone,
    level,
    value: isCollected ? formatShort(current, definition.unit) : undefined,
    // 還沒收集的卡片，只有裡面真的有保單看不準時才提醒
    recheck: blockRules(block).some((hit) => isCollected || hit.itemId),
  };
}
