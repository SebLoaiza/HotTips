
function money(cents) {
    return `$${(
        (Number(cents) || 0) / 100
    ).toFixed(2)}`;
}

function isCapturedCredit(payment) {
    return (
        String(payment.status || "").trim().toUpperCase() === "CAPTURED" &&
        String(payment.type || "").trim().toUpperCase() === "CREDIT"
    );
}

export function renderCashTipSummary(
    mealBlocks,
    selectedDay = null
) {
    const output = document.getElementById("cashTipSummary");

    if (!output) return;

    output.innerHTML = "";

    const blocksToRender = selectedDay
        ? mealBlocks.filter(block => block.day_key === selectedDay)
        : mealBlocks;

    let grandCashSales = 0;
    let grandCashDrop = 0;
    let grandCashTips = 0;
    let grandCardTips = 0;
    let grandTotalTips = 0;

    // Prevent duplicate payment IDs from being counted twice.
    const seenPaymentIds = new Set();

    // =================================================
    // GET CARD TIPS + GRATUITY FROM ORDER PAYMENTS
    // =================================================

    function getOrderCardTotal(order) {
        let total = 0;

        for (const payment of (order.payments || [])) {
            if (!isCapturedCredit(payment)) continue;

            const paymentId = String(
                payment.payment_id || ""
            ).trim();

            if (paymentId && seenPaymentIds.has(paymentId)) {
                continue;
            }

            if (paymentId) {
                seenPaymentIds.add(paymentId);
            }

            total +=
                (Number(payment.tip) || 0) +
                (Number(payment.gratuity) || 0);
        }

        return total;
    }

    // =================================================
    // CALCULATE ALL BLOCK TOTALS ONCE
    // =================================================

    const summaries = blocksToRender.map(block => {
        let blockCashSales = 0;
        let blockCashDrop = 0;
        let blockCashTips = 0;
        let blockCardTips = 0;

        const employees = (block.employees || []).map(employee => {
            const cashSales = Number(employee.cash_sales) || 0;
            const cashDrop = Number(employee.cash_drop) || 0;

            // Cash tips = cash drop - cash sales.
            const cashTips = cashDrop - cashSales;

            let cardTotal = 0;

            for (const order of (employee.orders || [])) {
                cardTotal += getOrderCardTotal(order);
            }

            blockCashSales += cashSales;
            blockCashDrop += cashDrop;
            blockCashTips += cashTips;
            blockCardTips += cardTotal;

            return {
                employee,
                cashSales,
                cashDrop,
                cashTips,
                cardTotal,
                totalTips: cashTips + cardTotal
            };
        });

        // =================================================
        // ONLINE / MEAL-BLOCK ORDERS
        // =================================================

        let onlineCardTotal = 0;

        for (const order of (block.orders || [])) {
            onlineCardTotal += getOrderCardTotal(order);
        }

        blockCardTips += onlineCardTotal;

        const blockTotalTips =
            blockCashTips + blockCardTips;

        grandCashSales += blockCashSales;
        grandCashDrop += blockCashDrop;
        grandCashTips += blockCashTips;
        grandCardTips += blockCardTips;
        grandTotalTips += blockTotalTips;

        return {
            block,
            employees,
            blockCashSales,
            blockCashDrop,
            blockCashTips,
            blockCardTips,
            onlineCardTotal,
            blockTotalTips
        };
    });

    // =================================================
    // INDIVIDUAL MEAL BLOCK TABLES
    // =================================================

    for (const summary of summaries) {
        const {
            block,
            employees,
            blockCashSales,
            blockCashDrop,
            blockCashTips,
            blockCardTips,
            onlineCardTotal
        } = summary;

        const wrap = document.createElement("div");
        wrap.className = "panel";

        let html = `
            <h3>${block.meal} • ${block.date}</h3>

            <table class="summary-table">
                <thead>
                    <tr>
                        <th>Employee</th>
                        <th>Cash Payments</th>
                        <th>Cash Drop</th>
                        <th>Cash Tips</th>
                        <th>Card Tips + Gratuity</th>
                    </tr>
                </thead>
                <tbody>
        `;

        // =================================================
        // EMPLOYEE ROWS
        // =================================================

        for (const entry of employees) {
            const {
                employee,
                cashSales,
                cashDrop,
                cashTips,
                cardTotal
            } = entry;

            html += `
                <tr>
                    <td>${employee.name}</td>
                    <td>${money(cashSales)}</td>
                    <td>${money(cashDrop)}</td>
                    <td>${money(cashTips)}</td>
                    <td>${money(cardTotal)}</td>
                </tr>
            `;
        }

        // =================================================
        // ONLINE ORDER ROW
        // =================================================

        if (onlineCardTotal > 0) {
            html += `
                <tr>
                    <td>ONLINE ORDERS</td>
                    <td>${money(0)}</td>
                    <td>${money(0)}</td>
                    <td>${money(0)}</td>
                    <td>${money(onlineCardTotal)}</td>
                </tr>
            `;
        }

        // =================================================
        // BLOCK TOTALS
        // =================================================

        html += `
            <tr>
                <th>Total</th>
                <th>${money(blockCashSales)}</th>
                <th>${money(blockCashDrop)}</th>
                <th>${money(blockCashTips)}</th>
                <th>${money(blockCardTips)}</th>
            </tr>
                </tbody>
            </table>
        `;

        wrap.innerHTML = html;
        output.appendChild(wrap);
    }

    // =================================================
    // OVERALL TABLE
    // =================================================

    if (summaries.length > 0) {
        const totalWrap = document.createElement("div");
        totalWrap.className = "panel";

        let totalHtml = `
            <h3>Overall Tip Totals</h3>

            <table class="summary-table">
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Meal</th>
                        <th>Employee</th>
                        <th>Cash Sales</th>
                        <th>Cash Drop</th>
                        <th>Cash Tips</th>
                        <th>Card Tips + Gratuity</th>
                        <th>Total Tips</th>
                    </tr>
                </thead>
                <tbody>
        `;

        // =================================================
        // EMPLOYEE AND ONLINE ROWS
        // =================================================

        for (const summary of summaries) {
            const { block, employees, onlineCardTotal } = summary;

            for (const entry of employees) {
                const {
                    employee,
                    cashSales,
                    cashDrop,
                    cashTips,
                    cardTotal,
                    totalTips
                } = entry;

                totalHtml += `
                    <tr>
                        <td>${block.date}</td>
                        <td>${block.meal}</td>
                        <td>${employee.name}</td>
                        <td>${money(cashSales)}</td>
                        <td>${money(cashDrop)}</td>
                        <td>${money(cashTips)}</td>
                        <td>${money(cardTotal)}</td>
                        <td>${money(totalTips)}</td>
                    </tr>
                `;
            }

            if (onlineCardTotal > 0) {
                totalHtml += `
                    <tr>
                        <td>${block.date}</td>
                        <td>${block.meal}</td>
                        <td>ONLINE ORDERS</td>
                        <td>${money(0)}</td>
                        <td>${money(0)}</td>
                        <td>${money(0)}</td>
                        <td>${money(onlineCardTotal)}</td>
                        <td>${money(onlineCardTotal)}</td>
                    </tr>
                `;
            }
        }

        // =================================================
        // GRAND TOTAL
        // =================================================

        totalHtml += `
                    <tr>
                        <th colspan="3">GRAND TOTAL</th>
                        <th>${money(grandCashSales)}</th>
                        <th>${money(grandCashDrop)}</th>
                        <th>${money(grandCashTips)}</th>
                        <th>${money(grandCardTips)}</th>
                        <th>${money(grandTotalTips)}</th>
                    </tr>
                </tbody>
            </table>
        `;

        totalWrap.innerHTML = totalHtml;
        output.appendChild(totalWrap);
    }

    console.log("TIP SUMMARY TOTALS", {
        cashSales: money(grandCashSales),
        cashDrop: money(grandCashDrop),
        cashTips: money(grandCashTips),
        cardTipsAndGratuity: money(grandCardTips),
        totalTips: money(grandTotalTips),
        calculatedCheck: money(grandCashTips + grandCardTips)
    });
}
