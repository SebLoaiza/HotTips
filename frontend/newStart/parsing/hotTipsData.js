
import { createMealBlocks } from "./mealBlocks.js";

// Normalize names so employee and server names can be compared
function normalizeName(name) {
    if (!name) return "";

    let cleaned = name.trim().replace(/\s+/g, " ");

    // Convert "Last, First" into "First Last"
    if (cleaned.includes(",")) {
        const parts = cleaned.split(",");

        if (parts.length === 2) {
            cleaned = `${parts[1].trim()} ${parts[0].trim()}`;
        }
    }

    return cleaned.toUpperCase();
}

// Create the final HotTips data structure
export function createHotTipsData() {
    return {
        mealBlocks: []
    };
}

// Build meal blocks from parsed shifts
export function buildHotTipsMealBlocks(hotTipsData, shifts) {
    hotTipsData.mealBlocks = createMealBlocks(shifts);
    return hotTipsData;
}

// Reset employee totals before attaching orders
function resetEmployeeTotals(employee) {
    employee.orders = [];

    employee.card_sales = 0;
    employee.card_tips = 0;

    employee.cash_sales = 0;
    employee.cash_drop = 0;
    employee.cash_tips = 0;

    employee.order_sales = 0;
    employee.cash_available = 0;
}

// Get the previous calendar date in YYYY-MM-DD format
function getPreviousDayKey(dayKey) {
    if (!dayKey || typeof dayKey !== "string") {
        return null;
    }

    const date = new Date(`${dayKey}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    date.setUTCDate(date.getUTCDate() - 1);

    return date.toISOString().slice(0, 10);
}

// Find a meal block using the order timestamp.
// The order timestamp is always the source of truth for placement.
function findMealBlockByOrderTime(mealBlocks, orderDay, orderTime) {
    if (orderTime === null || orderTime === undefined) {
        return null;
    }

    const time = Number(orderTime);

    if (!Number.isFinite(time)) {
        return null;
    }

    // First, check the order's actual calendar date.
    const sameDayBlock = mealBlocks.find(block =>
        block.day_key === orderDay &&
        time >= block.start &&
        time < block.end
    );

    if (sameDayBlock) {
        return sameDayBlock;
    }

    // If the order occurred after midnight, check the previous
    // calendar day's dinner block for an overnight extension.
    const previousDay = getPreviousDayKey(orderDay);

    if (!previousDay) {
        return null;
    }

    const previousDinnerBlock = mealBlocks.find(block => {

        if (
            block.day_key !== previousDay ||
            block.meal?.toUpperCase() !== "DINNER" ||
            block.end <= 1440
        ) {
            return false;
        }

        // Convert the order time to minutes on the previous day's
        // timeline. For example, 12:06 AM becomes minute 1446.
        const overnightTime = time + 1440;

        return (
            overnightTime >= block.start &&
            overnightTime < block.end
        );
    });

    return previousDinnerBlock || null;
}

// Attach reconstructed orders to their employees or meal blocks
export function attachOrdersToEmployees(hotTipsData, orders) {

    // Reset existing orders and calculated totals
    hotTipsData.mealBlocks.forEach(block => {
        block.orders = [];

        block.employees.forEach(resetEmployeeTotals);
    });

    let attachedEmployeeOrders = 0;
    let attachedOnlineOrders = 0;
    let unmatchedOrders = 0;
    let inferredMealOrders = 0;
    let overnightOrders = 0;

    orders.forEach(order => {

        const orderDay = order.order_day;
        const serverName = normalizeName(order.server);

        // Always determine placement using the order timestamp.
        // Do not use the Meal/Service field or payment timestamp.
        const mealBlock = findMealBlockByOrderTime(
            hotTipsData.mealBlocks,
            orderDay,
            order.order_time_min
        );

        if (!mealBlock) {
            unmatchedOrders++;

            console.warn("No matching meal block for order timestamp:", {
                order_id: order.order_id,
                order_day: orderDay,
                order_time_min: order.order_time_min,
                service: order.service,
                server: order.server
            });

            return;
        }

        // Track orders whose meal was inferred from the timestamp
        inferredMealOrders++;

        // Detect orders assigned to the previous day's overnight dinner
        if (mealBlock.day_key !== orderDay) {
            overnightOrders++;

            console.log("Overnight order assigned to previous dinner:", {
                order_id: order.order_id,
                order_day: orderDay,
                meal_block_date: mealBlock.date,
                meal_block_day_key: mealBlock.day_key,
                order_time_min: order.order_time_min,
                meal: mealBlock.meal
            });
        }

        console.log("Meal determined from order timestamp:", {
            order_id: order.order_id,
            order_day: orderDay,
            order_time_min: order.order_time_min,
            meal_block_date: mealBlock.date,
            meal: mealBlock.meal
        });

        // Online orders belong in mealBlock.orders
        const isOnlineOrder =
            order.source?.trim().toUpperCase() === "ONLINE" ||
            serverName === "DEFAULT ONLINE ORDERING";

        if (isOnlineOrder) {
            mealBlock.orders.push(order);
            attachedOnlineOrders++;
            return;
        }

        // Find the employee who served the order
        const employee = mealBlock.employees.find(employee =>
            normalizeName(employee.normalized_name) === serverName
        );

        if (!employee) {
            unmatchedOrders++;

            console.warn("No matching employee for order:", {
                order_id: order.order_id,
                order_day: orderDay,
                meal: mealBlock.meal,
                meal_block_date: mealBlock.date,
                server: order.server
            });

            return;
        }

        // Attach the complete reconstructed order
        employee.orders.push(order);
        attachedEmployeeOrders++;

        // Calculate employee totals from captured payments
        const payments = Array.isArray(order.payments)
            ? order.payments
            : [];

        payments.forEach(payment => {

            if (payment.status?.trim().toUpperCase() !== "CAPTURED") {
                return;
            }

            const type = payment.type?.trim().toUpperCase();

            const amount = Number(payment.amount) || 0;
            const tip = Number(payment.tip) || 0;
            const gratuity = Number(payment.gratuity) || 0;

            if (type === "CREDIT") {
                employee.card_sales += amount;

                // Include both card tips and gratuity
                employee.card_tips += tip + gratuity;
            }

            if (type === "CASH") {
                employee.cash_sales += amount;
                employee.cash_tips += tip;
            }
        });

        // Add order-level sales when the amount is available
        if (
            order.amount !== null &&
            order.amount !== undefined &&
            Number.isFinite(Number(order.amount))
        ) {
            employee.order_sales += Number(order.amount);
        }
    });

    console.log("========== ORDER ATTACHMENT ==========");
    console.log("Total orders:", orders.length);
    console.log("Employee orders attached:", attachedEmployeeOrders);
    console.log("Online orders attached:", attachedOnlineOrders);
    console.log("Orders placed using order timestamps:", inferredMealOrders);
    console.log("Overnight orders assigned to previous dinner:", overnightOrders);
    console.log("Unmatched orders:", unmatchedOrders);

    console.log("========== ONLINE ORDER TOTALS ==========");

    hotTipsData.mealBlocks.forEach(block => {

        // Total captured online credit card tips + gratuities (in cents).
        block.online_total = block.orders.reduce(
            (total, order) => {

                const payments = Array.isArray(order.payments)
                    ? order.payments
                    : [];

                const onlineCardTips = payments.reduce(
                    (paymentTotal, payment) => {

                        if (
                            payment.status?.trim().toUpperCase() !== "CAPTURED" ||
                            payment.type?.trim().toUpperCase() !== "CREDIT"
                        ) {
                            return paymentTotal;
                        }

                        return paymentTotal
                            + (Number(payment.tip) || 0)
                            + (Number(payment.gratuity) || 0);
                    },
                    0
                );

                return total + onlineCardTips;
            },
            0
        );

        console.log(block.date, block.meal, {
            online_orders: block.orders.length,
            online_card_tips_and_gratuity: block.online_total
        });
    });

    console.log("========== EMPLOYEE PAYMENT TOTALS ==========");

    hotTipsData.mealBlocks.forEach(block => {
        block.employees.forEach(employee => {
            console.log(employee.name, {
                orders: employee.orders.length,
                card_sales: employee.card_sales,
                card_tips_including_gratuity: employee.card_tips,
                cash_sales: employee.cash_sales,
                cash_tips: employee.cash_tips,
                order_sales: employee.order_sales
            });
        });
    });

    return hotTipsData;
}

// Return the final HotTips data
export function getHotTipsData(hotTipsData) {
    return hotTipsData;
}
