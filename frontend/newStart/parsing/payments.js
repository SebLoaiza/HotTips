
import { readCsv } from "./csv.js";

// Convert dollar amounts to integer cents.
function toCents(value) {
    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return 0;
    }

    return Math.round(amount * 100);
}

// Convert a CSV date/time into a JavaScript Date.
function parseDateTime(value) {
    if (!value) return null;

    const match = value.trim().match(
        /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i
    );

    if (!match) return null;

    const [, month, day, rawYear, rawHour, rawMinute, period] = match;

    let year = Number(rawYear);

    if (year < 100) {
        year += 2000;
    }

    let hour = Number(rawHour);
    const minute = Number(rawMinute);

    if (period.toUpperCase() === "AM" && hour === 12) {
        hour = 0;
    } else if (period.toUpperCase() === "PM" && hour !== 12) {
        hour += 12;
    }

    return new Date(
        year,
        Number(month) - 1,
        Number(day),
        hour,
        minute
    );
}

// Convert a date into YYYY-MM-DD using local time.
function getDayKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

export async function parsePayments(file) {
    if (!file) {
        console.log("PAYMENT CSV: No file selected.");
        return {
            orders: [],
            rawRows: []
        };
    }

    const rows = await readCsv(file);
    const orderGroups = new Map();

    rows.forEach(row => {
        const orderId = row["Order Id"]?.trim();

        if (!orderId) return;

        const orderDate = parseDateTime(row["Order Date"]);

        if (!orderGroups.has(orderId)) {
            orderGroups.set(orderId, {
                order_id: orderId,
                order_number: row["Order #"]?.trim() || "",
                order_day: orderDate ? getDayKey(orderDate) : "",
                order_time_min: orderDate
                    ? orderDate.getHours() * 60 + orderDate.getMinutes()
                    : null,
                order_timestamp: orderDate
                    ? orderDate.toISOString()
                    : "",
                server: row["Server"]?.trim() || "",
                service: row["Service"]?.trim() || "",
                amount: null,
                tip: 0,
                gratuity: 0,
                payments: [],
                cash_payment: 0,
                card_payment: 0,
                other_payment: 0,
                source: row["Source"]?.trim() || ""
            });
        }

        const order = orderGroups.get(orderId);

        const type = row["Type"]?.trim() || "";
        const status = row["Status"]?.trim() || "";

        const payment = {
            payment_id: row["Payment Id"]?.trim() || "",
            order_id: orderId,
            order_number: row["Order #"]?.trim() || "",
            server: row["Server"]?.trim() || "",
            type,
            amount: toCents(row["Amount"]),
            amount_tendered: toCents(row["Amount Tendered"]),
            tip: toCents(row["Tip"]),
            gratuity: toCents(row["Gratuity"]),
            payments: [],
            status
        };

        order.payments.push(payment);

        // Only captured payments contribute to order totals.
        if (status.trim().toUpperCase() === "CAPTURED") {
            order.tip += payment.tip;
            order.gratuity += payment.gratuity;

            const normalizedType = type.trim().toUpperCase();

            if (normalizedType === "CASH") {
                order.cash_payment += payment.amount;
            } else if (normalizedType === "CREDIT") {
                order.card_payment += payment.amount;
            } else {
                order.other_payment += payment.amount;
            }
        }
    });

    const orders = Array.from(orderGroups.values());

    console.log("========== RECONSTRUCTED ORDERS ==========");
    console.log("CSV rows:", rows.length);
    console.log("Unique orders:", orders.length);
    console.log(orders);

    return {
        orders,
        rawRows: rows
    };
}
