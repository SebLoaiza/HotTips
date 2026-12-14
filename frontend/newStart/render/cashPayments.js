
export function renderCashCollectedTables(mealBlocks) {
    const output = document.getElementById("cashCollectedTables");

    if (!output) return;

    output.innerHTML = "";

    const meals = ["Lunch", "Dinner"];

    for (const meal of meals) {
        const blocks = mealBlocks
            .filter(block => block.meal === meal)
            .sort((a, b) => a.day_key.localeCompare(b.day_key));

        if (blocks.length === 0) continue;

        const employeeMap = new Map();

        for (const block of blocks) {
            for (const employee of block.employees || []) {
                if (!employeeMap.has(employee.employee_id)) {
                    employeeMap.set(
                        employee.employee_id,
                        employee.name || employee.employee_id
                    );
                }
            }
        }

        const title = document.createElement("h4");
        title.className = "table-title";
        title.textContent = `${meal} Cash Payments`;
        output.appendChild(title);

        const table = document.createElement("table");
        table.className = "summary-table";

        let html = `
            <thead>
                <tr>
                    <th>Employee</th>
                    ${blocks.map(block => `<th>${block.date}</th>`).join("")}
                    <th>Total</th>
                </tr>
            </thead>
            <tbody>
        `;

        let grandTotal = 0;

        for (const [employeeId, employeeName] of employeeMap) {
            let employeeTotal = 0;

            html += `<tr><td>${escapeHtml(employeeName)}</td>`;

            for (const block of blocks) {
                const employee = (block.employees || []).find(
                    item => item.employee_id === employeeId
                );

                const amount = Number(employee?.cash_sales) || 0;
                employeeTotal += amount;

                html += `<td>${money(amount)}</td>`;
            }

            grandTotal += employeeTotal;

            html += `<td><strong>${money(employeeTotal)}</strong></td></tr>`;
        }

        // Online orders are kept separate from employee rows.
        let onlineTotal = 0;
        const onlineByBlock = blocks.map(block => {
            const amount = (block.orders || []).reduce(
                (sum, order) => sum + getCapturedCash(order),
                0
            );

            onlineTotal += amount;
            return amount;
        });

        html += `<tr><td>Online Orders</td>`;

        for (const amount of onlineByBlock) {
            html += `<td>${money(amount)}</td>`;
        }

        html += `<td><strong>${money(onlineTotal)}</strong></td></tr>`;

        grandTotal += onlineTotal;

        // Daily and grand totals.
        html += `<tr><th>Total</th>`;

        let calculatedGrandTotal = 0;

        for (let i = 0; i < blocks.length; i++) {
            let dayTotal = onlineByBlock[i];

            for (const employee of blocks[i].employees || []) {
                dayTotal += Number(employee.cash_sales) || 0;
            }

            calculatedGrandTotal += dayTotal;
            html += `<th>${money(dayTotal)}</th>`;
        }

        html += `<th>${money(calculatedGrandTotal)}</th></tr>`;
        html += `</tbody>`;

        table.innerHTML = html;

        const wrapper = document.createElement("div");
        wrapper.className = "table-scroll";
        wrapper.appendChild(table);
        output.appendChild(wrapper);
    }
}

function getCapturedCash(order) {
    return (order.payments || []).reduce((sum, payment) => {
        if (
            String(payment.status || "").toUpperCase() !== "CAPTURED" ||
            String(payment.type || "").toUpperCase() !== "CASH"
        ) {
            return sum;
        }

        return sum + (Number(payment.amount) || 0);
    }, 0);
}

function money(cents) {
    return `$${((Number(cents) || 0) / 100).toFixed(2)}`;
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}
