
import { readCsv } from "./csv.js";

export async function parsePayments(file) {

    if (!file) {
        console.log("PAYMENT CSV: No file selected.");
        return [];
    }

    // Read the payment CSV
    const rows = await readCsv(file);

    console.log("========== RAW PAYMENT ROWS ==========");
    console.log("Total payment rows:", rows.length);

    // Store orders by their Order Id
    const orderGroups = new Map();

    rows.forEach(payment => {

        const orderId = payment["Order Id"]?.trim();

        // Skip rows without an Order Id
        if (!orderId) return;

        // Create an order if it does not already exist
        if (!orderGroups.has(orderId)) {
            orderGroups.set(orderId, {
                order_id: orderId,
                server: payment["Server"]?.trim() || "",
                payments: []
            });
        }

        // Attach only the payment information we need
        const order = orderGroups.get(orderId);

        order.payments.push({
            payment_id: payment["Payment Id"],
            type: payment["Type"],
            amount: Number(payment["Amount"]) || 0,
            tip: Number(payment["Tip"]) || 0,
            gratuity: Number(payment["Gratuity"]) || 0,
            status: payment["Status"]
        });
    });

    // Convert the Map into an array
    const orders = Array.from(orderGroups.values());

    console.log("========== GROUPED PAYMENT ORDERS ==========");
    console.log("Unique orders:", orders.length);

    // Calculate payment totals
    let totalCardTips = 0;
    let totalCashSales = 0;

    orders.forEach(order => {
        order.payments.forEach(payment => {

            // Ignore payments that were not captured
            if (payment.status !== "CAPTURED") return;

            // Card tips + gratuity
            if (payment.type === "Credit") {
                totalCardTips += payment.tip + payment.gratuity;
            }

            // Cash sales
            if (payment.type === "Cash") {
                totalCashSales += payment.amount;
            }
        });
    });

    console.log("========== PAYMENT TOTALS ==========");
    console.log("TOTAL CARD TIPS + GRATUITY:", `$${totalCardTips.toFixed(2)}`);
    console.log("TOTAL CASH SALES:", `$${totalCashSales.toFixed(2)}`);

    console.log("GROUPED ORDERS:", orders);

    return orders;
}
