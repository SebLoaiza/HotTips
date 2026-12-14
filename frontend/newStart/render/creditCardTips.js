
function formatCurrency(cents) {
    return (Number(cents || 0) / 100).toLocaleString("en-US", {
        style: "currency",
        currency: "USD"
    });
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}


// =====================================================
// PAYMENT HELPERS
// =====================================================

function isCapturedCredit(payment) {
    return (
        String(payment.status || "").trim().toUpperCase() === "CAPTURED" &&
        String(payment.type || "").trim().toUpperCase() === "CREDIT"
    );
}

function getCardTipsAndGratuity(payments) {
    return (payments || []).reduce((total, payment) => {
        if (!isCapturedCredit(payment)) {
            return total;
        }

        const tip = Number(payment.tip) || 0;
        const gratuity = Number(payment.gratuity) || 0;

        return total + tip + gratuity;
    }, 0);
}


// =====================================================
// EMPLOYEE TOTAL
// =====================================================

function calculateEmployeeCardTips(employee) {
    let total = 0;

    (employee.orders || []).forEach(order => {
        total += getCardTipsAndGratuity(order.payments);
    });

    return total;
}


// =====================================================
// ONLINE ORDER TOTAL
// =====================================================

function calculateOnlineCardTips(block) {
    let total = 0;

    (block.orders || []).forEach(order => {
        total += getCardTipsAndGratuity(order.payments);
    });

    return total;
}


// =====================================================
// RENDER CREDIT CARD TIPS TABLES
// =====================================================


export function renderTipTables(mealBlocks) {
    const container = document.getElementById("cardSalesTables");

    if (!container) {
        console.error("Could not find #cardSalesTables");
        return;
    }

    const meals = ["Lunch", "Dinner"];

    let grandTotal = 0;

    container.innerHTML = meals.map(meal => {
        const blocksForMeal = mealBlocksFor(mealBlocks, meal);

        const dates = [...new Set(
            blocksForMeal.map(block => block.date)
        )];

        const employees = new Map();

        blocksForMeal.forEach(block => {
            (block.employees || []).forEach(employee => {
                const employeeId =
                    employee.employee_id ||
                    employee.employee_name ||
                    employee.name ||
                    "unknown";

                const employeeName =
                    employee.employee_name ||
                    employee.name ||
                    employee.server ||
                    employee.employee_id ||
                    "Unknown Employee";

                if (!employees.has(employeeId)) {
                    employees.set(employeeId, {
                        employeeId,
                        employeeName,
                        totals: {},
                        total: 0
                    });
                }

                const employeeData = employees.get(employeeId);
                const amount = calculateEmployeeCardTips(employee);

                employeeData.totals[block.date] =
                    (employeeData.totals[block.date] || 0) + amount;

                employeeData.total += amount;
            });
        });

        const onlineTotals = {};

        blocksForMeal.forEach(block => {
            onlineTotals[block.date] = calculateOnlineCardTips(block);
        });

        const employeeRows = [...employees.values()].map(employee => `
            <tr>
                <td>${escapeHtml(employee.employeeName)}</td>

                ${dates.map(date => `
                    <td>${formatCurrency(employee.totals[date] || 0)}</td>
                `).join("")}

                <td><strong>${formatCurrency(employee.total)}</strong></td>
            </tr>
        `).join("");

        const onlineTotal = Object.values(onlineTotals)
            .reduce((sum, amount) => sum + amount, 0);

        const onlineRow = `
            <tr class="online-orders-row">
                <td><strong>Online Orders</strong></td>

                ${dates.map(date => `
                    <td>${formatCurrency(onlineTotals[date] || 0)}</td>
                `).join("")}

                <td><strong>${formatCurrency(onlineTotal)}</strong></td>
            </tr>
        `;

        const employeeTotal = [...employees.values()]
            .reduce((sum, employee) => sum + employee.total, 0);

        const mealTotal = employeeTotal + onlineTotal;

        grandTotal += mealTotal;

        const totalColumns = dates.map(date => {
            const dateTotal = [...employees.values()]
                .reduce((sum, employee) => {
                    return sum + (employee.totals[date] || 0);
                }, 0) + (onlineTotals[date] || 0);

            return `<td><strong>${formatCurrency(dateTotal)}</strong></td>`;
        }).join("");

        return `
            <div class="table-section">
                <h3 class="table-title">
                    ${meal} Tips &amp; Gratuity Earned
                </h3>

                <div class="table-scroll">
                    <table class="summary-table">
                        <thead>
                            <tr>
                                <th>Employee</th>

                                ${dates.map(date => `
                                    <th>${escapeHtml(date)}</th>
                                `).join("")}

                                <th>Total</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${employeeRows}
                            ${onlineRow}

                            <tr class="total-row">
                                <td><strong>${meal} Total</strong></td>
                                ${totalColumns}
                                <td><strong>${formatCurrency(mealTotal)}</strong></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }).join("");

    console.log("========== CARD TIPS AND GRATUITY TABLE ==========");
    console.log("Grand total:", formatCurrency(grandTotal));
}


// =====================================================
// FILTER MEAL BLOCKS
// =====================================================

function mealBlocksFor(mealBlocks, meal) {
    return (mealBlocks || []).filter(block => block.meal === meal);
}
