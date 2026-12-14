
import { renderTipTables } from "./creditCardTips.js";
import { renderCashCollectedTables } from "./cashPayments.js";

export function renderTables(hotTipsData) {
    const mealBlocks = hotTipsData.mealBlocks || [];

    renderTipTables(mealBlocks);
    renderCashCollectedTables(mealBlocks);
}
